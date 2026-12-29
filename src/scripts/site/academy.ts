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
