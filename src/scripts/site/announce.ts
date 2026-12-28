// IndexNow: telling Bing, Yandex and the engines that share their list that a page of ours
// is new, changed or gone, the minute it happens, instead of waiting for their next crawl.
// (Google does not take part; it reads the sitemaps.) The key is public by design: the
// protocol proves the site is ours by finding the same key at /<key>.txt on the site.
export const INDEXNOW_KEY = '2d788aadc0157751df4b79e5a58dea07';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const HOST = 'docsera.app';

/** The body of one announcement: our own pages only, each once, at most 500. Null when there is nothing to say. */
export function announceBody(urls: string[]): { host: string; key: string; keyLocation: string; urlList: string[] } | null {
	const own = [...new Set(urls.filter((u) => typeof u === 'string' && u.startsWith(`https://${HOST}/`) && !u.includes('/_gen/')))].slice(0, 500);
	return own.length ? { host: HOST, key: INDEXNOW_KEY, keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`, urlList: own } : null;
}
