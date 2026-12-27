// Writes one HTML page per public doctor and centre, and their sitemap.
//
//   node entity-pages.mjs --shell-root <built site> --out <built site>/_gen
//   node entity-pages.mjs --shell-root <built site> --check
//
// The site's /doctor/<token> and /center/<id> are one static shell each (nginx try_files).
// This asks the API for the public doctors, centres and centre teams (three anonymous
// reads, the same views the pages' scripts read), and writes <out>/doctor/<token>.html,
// <out>/center/<id>.html and <out>/sitemap-profiles.xml. nginx serves a profile's own
// file when there is one and the shell when there is not, so nothing depends on this
// having run: a failure leaves the files already on disk exactly as they are.
//
// It runs when the container starts and then every few minutes (nginx/40-entity-pages.sh),
// and once while the image is built. No request to the site ever waits for it.
//
// `--check` writes nothing and asks nothing: it applies every edit to the real shells with
// built-in rows, and fails when a shell no longer has a place the generator fills. The
// image build runs it, so a change to doctor.astro / center.astro that breaks the pages
// stops the build instead of reaching the site.
//
// Bundled to one file by `npm run build:tools` (esbuild), so the runtime image needs
// nothing but `node`.
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SUPABASE_URL, SUPABASE_ANON_KEY } from '../src/config/supabase-public.ts';
import { ID_RE, centerPage, doctorPage, profilesSitemap, teamsByCenter, type Row } from '../src/scripts/entity-pages.ts';
import { isOwnClinic } from '../src/scripts/site/profile-data.ts';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes('--' + name);
const opt = (name: string, fallback = '') => {
	const i = args.indexOf('--' + name);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const shellRoot = opt('shell-root');
const out = opt('out');
// Reads the profiles from here…
const api = (opt('api') || process.env.ENTITY_PAGES_API || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
// …and writes this address into the pages (photos). The two differ only when the
// container reaches the API by an inside address.
const publicApi = (opt('public-api') || process.env.ENTITY_PAGES_PUBLIC_API || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
const log = (msg: string) => console.log('entity-pages: ' + msg);

const PAGE = 500;
/** Every row of a view, a page at a time, in a stable order. */
async function readAll(view: string, query: string, order: string): Promise<Row[]> {
	const rows: Row[] = [];
	for (let offset = 0; offset < 50_000; offset += PAGE) {
		const res = await fetch(`${api}/rest/v1/${view}?${query}&order=${order}&limit=${PAGE}&offset=${offset}`, {
			headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
			signal: AbortSignal.timeout(20_000),
		});
		if (!res.ok) throw new Error(`${view}: HTTP ${res.status}`);
		const page = await res.json();
		if (!Array.isArray(page)) throw new Error(`${view}: not a list`);
		rows.push(...page);
		if (page.length < PAGE) break;
	}
	return rows;
}

/** Writes only when the content differs, through a temporary file, so nginx never serves half a page. */
async function put(file: string, content: string): Promise<boolean> {
	const old = await readFile(file, 'utf8').catch(() => null);
	if (old === content) return false;
	const tmp = file + '.tmp';
	await writeFile(tmp, content, 'utf8');
	await rename(tmp, file);
	return true;
}

/** Removes the pages of profiles that are no longer public. */
async function prune(dir: string, keep: Set<string>): Promise<number> {
	let gone = 0;
	for (const name of await readdir(dir).catch(() => [] as string[])) {
		if (!name.endsWith('.html') || keep.has(name)) continue;
		await rm(path.join(dir, name), { force: true });
		gone++;
	}
	return gone;
}

// Fictional rows for --check: every section filled, so every edit is exercised.
const CHECK_DOCTOR: Row = {
	id: '00000000-0000-4000-8000-000000000001', public_token: 'check001', title: 'د.', first_name: 'اسم', middle_name: 'أوسط', last_name: 'للفحص',
	gender: 'ذكر', specialty: 'طب الأسنان', specialty_key: 'dentistry', clinic: 'عيادة الفحص', doctor_image: 'a/profile/p.jpg',
	address: { city: 'دمشق', street: 'شارع الفحص', neighborhood: 'الحي' }, location: { lat: 33.5, lng: 36.3 },
	profile_description: { parts: [{ delta: [{ insert: 'نبذة للفحص. '.repeat(30) }] }] },
	opening_hours: { sat: [{ from: '09:00', to: '14:00' }], sun: [], mon: [{ from: '10:00', to: '24:00' }] },
	offered_services: { 'خدمة 1': '', 'خدمة 2': '', 'خدمة 3': '', 'خدمة 4': '', 'خدمة 5': '', 'خدمة 6': '', 'خدمة 7': '' },
	languages: ['ar', 'en'], is_bookable_subscription: true, verification_status: 'verified', require_confirmation: false,
};
const CHECK_CENTER: Row = {
	id: '00000000-0000-4000-8000-0000000000c1', name: 'مركز الفحص', type: 'medical_center', description: 'نبذة عن المركز. '.repeat(30),
	address: { city: 'دمشق', street: 'شارع الفحص', neighborhood: 'الحي', details: 'جانب المعلم' }, location: { lat: 33.5, lng: 36.3 },
	opening_hours: { sat: [{ from: '09:00', to: '14:00' }] }, specialties: ['طب الأسنان'], languages: ['ar'],
	offered_services: ['خدمة 1', 'خدمة 2', 'خدمة 3', 'خدمة 4', 'خدمة 5', 'خدمة 6', 'خدمة 7'], insurance_accepted: ['تأمين'], facilities: ['مرفق'],
};

async function main(): Promise<number> {
	if (!shellRoot || (!out && !flag('check'))) {
		console.error('usage: entity-pages --shell-root <site> (--out <dir> | --check)');
		return 2;
	}
	const [doctorShell, centerShell] = await Promise.all([
		readFile(path.join(shellRoot, 'doctor/index.html'), 'utf8'),
		readFile(path.join(shellRoot, 'center/index.html'), 'utf8'),
	]);
	const o = { api: publicApi };

	if (flag('check')) {
		const d = doctorPage(doctorShell, CHECK_DOCTOR, o);
		const c = centerPage(centerShell, CHECK_CENTER, [{ ...CHECK_DOCTOR, center_kind: 'member' }, { ...CHECK_DOCTOR, id: 'x2', public_token: 'check002' }], o);
		centerPage(centerShell, { id: CHECK_CENTER.id, name: 'مركز' }, [], o);
		doctorPage(doctorShell, { public_token: 'check003' }, o);
		log(`check passed (doctor page ${d.length} bytes, centre page ${c.length} bytes)`);
		return 0;
	}

	const [allDoctors, allCenters, links] = await Promise.all([
		readAll('public_doctors', 'select=*&is_active=eq.true', 'id'),
		readAll('public_centers', 'select=*', 'id'),
		readAll('public_center_doctors', 'select=center_id,doctor_id,kind,opening_hours,joined_at', 'joined_at,doctor_id'),
	]);
	// An id becomes a file name and a link: anything but the safe alphabet is left out.
	const doctors = allDoctors.filter((d) => ID_RE.test(String(d.public_token || '')));
	// A doctor's own clinic record (`solo`) is not a centre: the app lists it nowhere, and
	// the doctor's page is its page. /center/<its id> keeps answering the plain shell.
	const centers = allCenters.filter((c) => ID_RE.test(String(c.id || '')) && c.is_active !== false && !isOwnClinic(c));
	const teams = teamsByCenter(links, doctors);

	await mkdir(path.join(out, 'doctor'), { recursive: true });
	await mkdir(path.join(out, 'center'), { recursive: true });
	let changed = 0, failed = 0;
	const kept = { doctor: new Set<string>(), center: new Set<string>() };
	const write = async (kind: 'doctor' | 'center', id: string, make: () => string) => {
		kept[kind].add(id + '.html');
		try {
			if (await put(path.join(out, kind, id + '.html'), make())) changed++;
		} catch (err) {
			// One profile that cannot be written never stops the others; its old page,
			// if it has one, stays. Ids only in the log, never a name.
			failed++;
			console.error(`entity-pages: ${kind} ${id.slice(0, 8)}: ${(err as Error).message}`);
		}
	};
	for (const d of doctors) await write('doctor', d.public_token, () => doctorPage(doctorShell, d, o));
	for (const c of centers) await write('center', c.id, () => centerPage(centerShell, c, teams.get(String(c.id)) || [], o));

	// An empty answer where there were pages is far more likely a fault than every
	// profile leaving at once: nothing is removed on it.
	let removed = 0;
	if (doctors.length) removed += await prune(path.join(out, 'doctor'), kept.doctor);
	if (allCenters.length) removed += await prune(path.join(out, 'center'), kept.center);
	if (doctors.length || centers.length) {
		if (await put(path.join(out, 'sitemap-profiles.xml'), profilesSitemap(doctors, centers))) changed++;
	}

	if (changed || removed || failed || flag('verbose')) {
		log(`${doctors.length} doctors, ${centers.length} centres: ${changed} written, ${removed} removed` + (failed ? `, ${failed} failed` : ''));
	}
	return failed ? 1 : 0;
}

main().then((code) => process.exit(code), (err) => {
	console.error('entity-pages: ' + (err?.message || err));
	process.exit(1);
});
