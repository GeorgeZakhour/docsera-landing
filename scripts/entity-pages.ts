// Writes one HTML page per public doctor and centre, the listing pages those doctors
// support (/doctors/<specialty>/<city>/<neighbourhood>/), and their sitemap.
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
import { mkdir, readFile, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SUPABASE_URL, SUPABASE_ANON_KEY } from '../src/config/supabase-public.ts';
import { INDEXNOW_ENDPOINT, announceBody } from '../src/scripts/site/announce.ts';
import { ID_RE, centerPage, centerUrl, doctorPage, doctorUrl, listingPage, listingUrl, listings, profilesSitemap, teamsByCenter, videoPage, VIDEO_CODE_RE, type Row } from '../src/scripts/entity-pages.ts';
import { SOCIAL_NETWORKS } from '../src/scripts/site/social-links.ts';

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

/** Removes the listing pages no doctor supports any more, and the folders they leave empty. */
async function pruneListings(dir: string, keep: Set<string>): Promise<number> {
	let gone = 0;
	for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
		if (entry.isDirectory()) gone += await pruneListings(path.join(dir, entry.name), keep);
	}
	if (!keep.has(dir)) {
		const page = path.join(dir, 'index.html');
		if (await readFile(page).then(() => true, () => false)) { await rm(page, { force: true }); gone++; }
		// Only when nothing is left inside: a folder that still holds a page stays.
		if ((await readdir(dir).catch(() => ['x'])).length === 0) await rmdir(dir).catch(() => {});
	}
	return gone;
}

// Fictional rows for --check: every section filled, so every edit is exercised. All nine
// social networks, so a logo missing from a built shell stops the build.
const CHECK_SOCIAL = [
	'https://www.facebook.com/check', 'https://www.instagram.com/check', 'https://wa.me/963900000000', 'https://t.me/check',
	'https://www.youtube.com/@check', 'https://www.tiktok.com/@check', 'https://www.linkedin.com/in/check', 'https://x.com/check',
	'https://www.snapchat.com/add/check',
].map((url, i) => ({ network: SOCIAL_NETWORKS[i], url }));
const CHECK_DOCTOR: Row = {
	id: '00000000-0000-4000-8000-000000000001', public_token: 'check001', title: 'د.', first_name: 'اسم', middle_name: 'أوسط', last_name: 'للفحص', name_latin: 'Check Name',
	gender: 'ذكر', specialty: 'طب الأسنان', specialty_key: 'dentistry', clinic: 'عيادة الفحص', doctor_image: 'a/profile/p.jpg',
	address: { city: 'دمشق', street: 'شارع الفحص', neighborhood: 'الحي' }, location: { lat: 33.5, lng: 36.3 },
	profile_description: { parts: [{ delta: [{ insert: 'نبذة للفحص. '.repeat(30) }] }] },
	opening_hours: { sat: [{ from: '09:00', to: '14:00' }], sun: [], mon: [{ from: '10:00', to: '24:00' }] },
	offered_services: { 'زراعة الأسنان': '', 'خدمة 2': '', 'خدمة 3': '', 'خدمة 4': '', 'خدمة 5': '', 'خدمة 6': '', 'خدمة 7': '' },
	pricing: [{ service: 'زراعة الأسنان', amount: '100000', currency: 'SYP' }],
	faqs: { 'سؤال أول للفحص؟': 'جواب للفحص. '.repeat(5), 'سؤال ثانٍ للفحص؟': 'جواب للفحص. '.repeat(5) },
	languages: ['ar', 'en'], is_bookable_subscription: true, verification_status: 'verified', require_confirmation: false,
	contact_mobile: '00963900000000', contact_phones: [{ city_code: '011', number: '0000000' }],
	social_links: CHECK_SOCIAL,
};
const CHECK_CENTER: Row = {
	id: '00000000-0000-4000-8000-0000000000c1', name: 'مركز الفحص', type: 'medical_center', description: 'نبذة عن المركز. '.repeat(30),
	address: { city: 'دمشق', street: 'شارع الفحص', neighborhood: 'الحي', details: 'جانب المعلم' }, location: { lat: 33.5, lng: 36.3 },
	opening_hours: { sat: [{ from: '09:00', to: '14:00' }] }, specialties: ['طب الأسنان'], languages: ['ar'],
	offered_services: ['خدمة 1', 'خدمة 2', 'خدمة 3', 'خدمة 4', 'خدمة 5', 'خدمة 6', 'خدمة 7'], insurance_accepted: ['تأمين'], facilities: ['مرفق'],
	mobile_number: '00963900000000', phones: [{ city_code: '011', number: '0000000' }],
	social_links: CHECK_SOCIAL,
};

async function main(): Promise<number> {
	if (!shellRoot || (!out && !flag('check'))) {
		console.error('usage: entity-pages --shell-root <site> (--out <dir> | --check)');
		return 2;
	}
	const [doctorShell, centerShell, listingShell, videoShell] = await Promise.all([
		readFile(path.join(shellRoot, 'doctor/index.html'), 'utf8'),
		readFile(path.join(shellRoot, 'center/index.html'), 'utf8'),
		readFile(path.join(shellRoot, 'doctors/index.html'), 'utf8'),
		readFile(path.join(shellRoot, 'v/index.html'), 'utf8'),
	]);
	const o: { api: string; listings?: ReturnType<typeof listings> } = { api: publicApi };

	if (flag('check')) {
		const d = doctorPage(doctorShell, CHECK_DOCTOR, o);
		const c = centerPage(centerShell, CHECK_CENTER, [{ ...CHECK_DOCTOR, center_kind: 'member' }, { ...CHECK_DOCTOR, id: 'x2', public_token: 'check002' }], o);
		centerPage(centerShell, { id: CHECK_CENTER.id, name: 'مركز' }, [], o);
		doctorPage(doctorShell, { public_token: 'check003' }, o);
		videoPage(videoShell, { code: 'check1', title: 'فيديو الفحص', blurb: 'للفحص', thumb: 't/1-0a.jpg' }, o);
		const checkDoctors = [CHECK_DOCTOR, { ...CHECK_DOCTOR, id: '00000000-0000-4000-8000-000000000002', public_token: 'check002', gender: 'أنثى', opening_hours: { fri: [{ from: '10:00', to: '13:00' }] }, faqs: { 'سؤال ثالث للفحص؟': 'جواب للفحص. '.repeat(5) } }];
		const pages = listings(checkDoctors);
		for (const l of pages) listingPage(listingShell, l, o);
		doctorPage(doctorShell, CHECK_DOCTOR, { ...o, listings: pages });
		for (const kind of ['city', 'area', 'women', 'friday', 'specialty', 'hub', 'services', 'service-city', 'questions']) {
			if (!pages.some((l) => l.kind === kind)) throw new Error(`check: the built-in rows made no «${kind}» page`);
		}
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
	const centers = allCenters.filter((c) => ID_RE.test(String(c.id || '')) && c.is_active !== false);
	const teams = teamsByCenter(links, doctors);
	const pages = listings(doctors);
	o.listings = pages;

	await mkdir(path.join(out, 'doctor'), { recursive: true });
	await mkdir(path.join(out, 'center'), { recursive: true });
	let changed = 0, failed = 0;
	const kept = { doctor: new Set<string>(), center: new Set<string>() };
	// The pages that are new or changed in this run, for --announce.
	const news: string[] = [];
	const write = async (kind: 'doctor' | 'center', id: string, make: () => string) => {
		kept[kind].add(id + '.html');
		try {
			if (await put(path.join(out, kind, id + '.html'), make())) { changed++; news.push(kind === 'doctor' ? doctorUrl(id) : centerUrl(id)); }
		} catch (err) {
			// One profile that cannot be written never stops the others; its old page,
			// if it has one, stays. Ids only in the log, never a name.
			failed++;
			console.error(`entity-pages: ${kind} ${id.slice(0, 8)}: ${(err as Error).message}`);
		}
	};
	for (const d of doctors) await write('doctor', d.public_token, () => doctorPage(doctorShell, d, o));
	for (const c of centers) await write('center', c.id, () => centerPage(centerShell, c, teams.get(String(c.id)) || [], o));

	// The listing pages: /doctors/<specialty>/<city>/<neighbourhood>/index.html. A path is
	// built from letters, digits and «-» only (listing-data.ts), so it stays under its folder.
	const listingDirs = new Set<string>();
	for (const l of pages) {
		const dir = path.join(out, ...l.path.split('/').filter(Boolean));
		listingDirs.add(dir);
		try {
			await mkdir(dir, { recursive: true });
			if (await put(path.join(dir, 'index.html'), listingPage(listingShell, l, o))) { changed++; news.push(listingUrl(l.path)); }
		} catch (err) {
			failed++;
			console.error(`entity-pages: listing ${l.kind}: ${(err as Error).message}`);
		}
	}

	// The guide videos that may be sent to a doctor: /v/<code>.html. Best effort: without them the shell answers.
	try {
		const res = await fetch(`${api}/rest/v1/rpc/rpc_academy_cards`, {
			method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(20_000),
		});
		if (!res.ok) throw new Error('HTTP ' + res.status);
		const videos = ((await res.json()) as Row[]).filter((v) => VIDEO_CODE_RE.test(String(v.code || '')));
		const dir = path.join(out, 'v');
		await mkdir(dir, { recursive: true });
		for (const v of videos) if (await put(path.join(dir, v.code + '.html'), videoPage(videoShell, v, o))) changed++;
		if (videos.length) await prune(dir, new Set(videos.map((v) => v.code + '.html')));
	} catch (err) {
		log(`videos: ${(err as Error).message}`);
	}

	// An empty answer where there were pages is far more likely a fault than every
	// profile leaving at once: nothing is removed on it.
	let removed = 0;
	if (doctors.length) removed += await prune(path.join(out, 'doctor'), kept.doctor);
	if (centers.length) removed += await prune(path.join(out, 'center'), kept.center);
	if (doctors.length) removed += await pruneListings(path.join(out, 'doctors'), listingDirs);
	if (doctors.length || centers.length) {
		if (await put(path.join(out, 'sitemap-profiles.xml'), profilesSitemap(doctors, centers, pages))) changed++;
	}

	// Bing, Yandex and the engines that share their list hear of a new or changed page now
	// (IndexNow). Best effort: an engine that cannot be reached changes nothing here.
	const body = flag('announce') ? announceBody(news) : null;
	if (body) {
		try {
			const res = await fetch(INDEXNOW_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
			log(`announced ${body.urlList.length} pages: ${res.status}`);
		} catch (err) {
			log(`announce failed: ${(err as Error).name}`);
		}
	}

	if (changed || removed || failed || flag('verbose')) {
		log(`${doctors.length} doctors, ${centers.length} centres, ${pages.length} listing pages: ${changed} written, ${removed} removed` + (failed ? `, ${failed} failed` : ''));
	}
	return failed ? 1 : 0;
}

main().then((code) => process.exit(code), (err) => {
	console.error('entity-pages: ' + (err?.message || err));
	process.exit(1);
});
