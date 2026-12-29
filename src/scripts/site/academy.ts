// The guide videos a sales rep sends to a doctor (/v/<code>-<token>, DocSera-Pro doc 202):
// the small rules shared by the page, its generator and their tests.

/** /v/<6 letters>-<10 letters> → the two parts, or null. */
export function videoPath(path: string): { code: string; token: string } | null {
	const m = /^\/v\/([A-Za-z0-9]{6})-([A-Za-z0-9]{10})\/?$/.exec(path);
	return m ? { code: m[1], token: m[2] } : null;
}

export const clock = (s: number) => {
	const t = Math.max(0, Math.floor(s)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, r = String(t % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};

/** The chapter that holds second `t`. */
export function chapterAt(starts: number[], t: number): number {
	let i = 0;
	starts.forEach((s, k) => { if (s <= t + 0.05) i = k; });
	return i;
}

/** One cell of a video's frame sheet (four in a row), closer in on the app's screen. */
export function frameStyle(sheet: string, i: number, count: number): string {
	const rows = Math.ceil(count / 4), row = Math.floor(i / 4);
	return `background-image:url("${sheet}");background-size:400% ${rows * 100}%;background-position:${((i % 4) / 3) * 100}% ${rows > 1 ? (row / (rows - 1)) * 100 : 0}%`;
}

/** A path inside our own picture bucket, or '' (the value comes from the server, it is still checked). */
export const picture = (api: string, path: unknown) =>
	typeof path === 'string' && /^[a-z]{1,8}\/[A-Za-z0-9._-]{1,120}$/.test(path) ? `${api}/storage/v1/object/public/academy/${path}` : '';

export const YT_ID = /^[A-Za-z0-9_-]{11}$/;

// ── a whole list (a topic, or «كل الفيديوهات») ──

const forms = new Intl.PluralRules('ar');
const counted = (n: number, one: string, two: string, few: string, many: string) =>
	({ one, two, few: `${n} ${few}` } as Record<string, string>)[forms.select(n)] ?? `${n} ${many}`;

/** «فيديو واحد», «فيديوهان», «8 فيديوهات», «76 فيديو» */
export const videosCount = (n: number) => counted(n, 'فيديو واحد', 'فيديوهان', 'فيديوهات', 'فيديو');

/** «47 دقيقة», «7 ساعات و43 دقيقة»; '' when it is not known. */
export function lasting(seconds: number): string {
	const all = Math.round(seconds / 60), h = Math.floor(all / 60), m = all % 60;
	const mins = m ? counted(m, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة') : '';
	if (!h) return mins;
	return counted(h, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة') + (mins ? ` و${mins}` : '');
}

/** The list's films under their topics, in the order they came: [name, places]. One nameless group for a single topic. */
export function groupsOf(list: { g?: string }[]): [string, number[]][] {
	const out: [string, number[]][] = [];
	list.forEach((v, i) => { const g = v.g || ''; if (out.at(-1)?.[0] === g) out.at(-1)![1].push(i); else out.push([g, [i]]); });
	return out;
}

/** Arabic as it is typed: no marks, one alef, ة as ه, ى as ي. */
export const folded = (s: string) =>
	s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

export type Seen = { at: number | null; t: number; done: number[] };

/** What this phone remembers of a list (by the films' numbers: a list may grow). Anything else than what we wrote is nothing. */
export function seenOf(raw: string | null): Seen {
	const none: Seen = { at: null, t: 0, done: [] }, num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
	try {
		const r = JSON.parse(raw || '');
		if (!r || typeof r !== 'object') return none;
		return { at: num(r.at) ? r.at : null, t: num(r.t) ? r.t : 0, done: Array.isArray(r.done) ? r.done.filter(num).slice(0, 500) : [] };
	} catch { return none; }
}

/** The film a list opens on: where the doctor stopped; when that one is finished, the first he has not seen. */
export function openOn(list: { n: number }[], s: Seen): { i: number; t: number } {
	const i = list.findIndex((v) => v.n === s.at);
	if (i >= 0 && !s.done.includes(list[i].n)) return { i, t: s.t };
	const rest = (from: number) => list.findIndex((v, k) => k >= from && !s.done.includes(v.n));
	const next = rest(i + 1) >= 0 ? rest(i + 1) : rest(0);
	return { i: Math.max(0, next), t: 0 };
}
