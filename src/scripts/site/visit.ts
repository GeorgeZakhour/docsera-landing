// Who is looking at a page, and where they came from. Pure rules — no window, no storage —
// so the pages' scripts and the Node tests read the same code.

/**
 * A program, not a person: a crawler, a link-preview fetcher, a monitor, a headless
 * browser. Their page loads must never reach a figure someone will read.
 */
const ROBOT_RE = new RegExp([
	// A crawler names itself «…bot/1.0» and gives its address «+http…» (a CUBOT phone does neither).
	'bot[/;)]', '\\+https?://', 'googlebot', 'bingbot', 'yandexbot', 'crawl', 'spider', 'slurp', 'preview', 'fetch', 'scan', 'monitor', 'checker',
	'headless', 'lighthouse', 'pagespeed', 'gtmetrix', 'pingdom', 'uptime', 'statuscake',
	'google-inspectiontool', 'googleother', 'mediapartners', 'adsbot', 'apis-google', 'feedfetcher',
	'facebookexternalhit', 'facebookcatalog', 'meta-external', 'whatsapp/', 'telegrambot', 'twitterbot',
	'linkedinbot', 'slackbot', 'discordbot', 'skypeuripreview', 'embedly', 'quora link',
	'gptbot', 'oai-searchbot', 'chatgpt-user', 'claudebot', 'claude-web', 'anthropic', 'perplexity',
	'ccbot', 'bytespider', 'amazonbot', 'applebot', 'petalbot', 'semrush', 'ahrefs', 'mj12', 'dotbot',
	'python-requests', 'curl/', 'wget/', 'go-http-client', 'node-fetch', 'axios/', 'okhttp', 'java/',
	'phantomjs', 'puppeteer', 'playwright', 'selenium', 'cypress',
].join('|'), 'i');

export function isRobot(userAgent: string, webdriver: boolean): boolean {
	if (webdriver) return true;
	const ua = String(userAgent || '').trim();
	if (!ua) return true;
	return ROBOT_RE.test(ua);
}

export type RefClass =
	| 'google' | 'bing' | 'yandex' | 'duckduckgo' | 'facebook' | 'instagram' | 'whatsapp' | 'telegram'
	| 'ai' | 'other' | 'direct';

const REF_HOSTS: [RegExp, RefClass][] = [
	[/(^|\.)google\.[a-z.]{2,6}$|(^|\.)googlequicksearchbox$|^com\.google\.android\./, 'google'],
	[/(^|\.)bing\.com$|(^|\.)msn\.com$/, 'bing'],
	[/(^|\.)yandex\.[a-z.]{2,6}$|(^|\.)ya\.ru$/, 'yandex'],
	[/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
	[/(^|\.)instagram\.com$/, 'instagram'],
	[/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$|(^|\.)messenger\.com$/, 'facebook'],
	[/(^|\.)whatsapp\.com$|(^|\.)wa\.me$/, 'whatsapp'],
	[/(^|\.)t\.me$|(^|\.)telegram\.org$|(^|\.)telegram\.me$/, 'telegram'],
	[/(^|\.)chatgpt\.com$|(^|\.)openai\.com$|(^|\.)perplexity\.ai$|(^|\.)copilot\.microsoft\.com$|(^|\.)gemini\.google\.com$|(^|\.)claude\.ai$/, 'ai'],
];

/**
 * The class of the page the visitor came from. Only the class ever leaves the browser —
 * never the address. `ownHost` is this site's host: a move inside the site is `direct`.
 */
export function referrerClass(referrer: string, ownHost: string): RefClass {
	const raw = String(referrer || '').trim();
	if (!raw) return 'direct';
	let host = '';
	try {
		host = new URL(raw).hostname.toLowerCase();
	} catch {
		return 'other';
	}
	if (!host) return 'other';
	const own = String(ownHost || '').toLowerCase();
	if (own && (host === own || host.endsWith('.' + own))) return 'direct';
	// The AI assistants first: gemini.google.com is a Google host too.
	for (const [re, cls] of [REF_HOSTS[REF_HOSTS.length - 1], ...REF_HOSTS]) if (re.test(host)) return cls;
	return 'other';
}

/** What brought the visitor, as the reach figures name it: the `?s=` tag, or `web`. */
export function viewSource(search: string): string {
	let s = '';
	try { s = new URLSearchParams(search || '').get('s') || ''; } catch { /* malformed → web */ }
	return /^[a-z_]{1,24}$/.test(s) && s !== 'all' && s !== 'direct' ? s : 'web';
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

export interface ReachEvent { name: string; properties: Record<string, string> }

/**
 * A reach event under the app's own names, keyed by the entity's id — so the figures that
 * already count the app's events count the site's too. Null when the id is not a UUID:
 * the readers cast it, and one bad row would break them.
 */
export function eventFor(
	name: string,
	idKey: 'doctor_id' | 'center_id',
	id: unknown,
	props: Record<string, string>,
): ReachEvent | null {
	if (!isUuid(id)) return null;
	return { name, properties: { ...props, [idKey]: id } };
}
