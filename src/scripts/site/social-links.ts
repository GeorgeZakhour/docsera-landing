// The doctor's / centre's own social accounts (`social_links` on the public views): which
// entries may become a link, what they are called, and the tiles that draw them. Pure — no
// DOM — so the profile-page generator, the pages' script and the Node tests share it.
//
// The server already stores canonical addresses only; this is the second check, on the
// reading side. Nothing that fails it becomes an href.

export const SOCIAL_NETWORKS = ['facebook', 'instagram', 'whatsapp', 'telegram', 'youtube', 'tiktok', 'linkedin', 'x', 'snapchat'] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export interface SocialLink { network: SocialNetwork; url: string }
export type SocialLogos = Partial<Record<SocialNetwork, string>>;
export type Lang = 'ar' | 'en';

const PER_NETWORK = 2;
const HOSTS: Record<SocialNetwork, string[]> = {
	facebook: ['www.facebook.com'],
	instagram: ['www.instagram.com'],
	whatsapp: ['wa.me', 'whatsapp.com'],
	telegram: ['t.me'],
	youtube: ['www.youtube.com'],
	tiktok: ['www.tiktok.com'],
	linkedin: ['www.linkedin.com'],
	x: ['x.com'],
	snapchat: ['www.snapchat.com'],
};

const isNetwork = (v: unknown): v is SocialNetwork => (SOCIAL_NETWORKS as readonly unknown[]).includes(v);

/** https, the network's own host written exactly (so no user-info and no port), and a path. */
export function isSafeSocialUrl(network: unknown, url: unknown): boolean {
	if (!isNetwork(network) || typeof url !== 'string' || url.length > 200) return false;
	// A canonical address is printable ASCII (anything else is percent-encoded).
	if (/[^\x21-\x7e]|["<>\\`]/.test(url)) return false;
	const m = /^https:\/\/([^/?#]*)\/[^/?#]/.exec(url);
	return !!m && HOSTS[network].includes(m[1]);
}

/** The accounts that may be shown: the fixed network order, two a network. Never throws. */
export function parseSocialLinks(raw: unknown): SocialLink[] {
	if (!Array.isArray(raw)) return [];
	const found: SocialLink[] = [];
	for (const e of raw) {
		const network = (e as any)?.network, url = (e as any)?.url;
		if (!isSafeSocialUrl(network, url) || found.some((l) => l.url === url)) continue;
		if (found.filter((l) => l.network === network).length >= PER_NETWORK) continue;
		found.push({ network, url });
	}
	return SOCIAL_NETWORKS.flatMap((n) => found.filter((l) => l.network === n));
}

/** True when two stored values draw the same row. */
export const sameSocialLinks = (a: unknown, b: unknown) => JSON.stringify(parseSocialLinks(a)) === JSON.stringify(parseSocialLinks(b));

const NAMES: Record<Lang, Record<SocialNetwork, string>> = {
	ar: { facebook: 'فيسبوك', instagram: 'إنستغرام', whatsapp: 'واتساب', telegram: 'تيليغرام', youtube: 'يوتيوب', tiktok: 'تيك توك', linkedin: 'لينكد إن', x: 'إكس', snapchat: 'سناب شات' },
	en: { facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp', telegram: 'Telegram', youtube: 'YouTube', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X', snapchat: 'Snapchat' },
};

/** Which account an address is: what tells two accounts of one network apart. */
function accountName(link: SocialLink, lang: Lang): string {
	const [, host, path, query] = /^https:\/\/([^/?#]*)\/([^?#]*)(?:\?([^#]*))?/.exec(link.url) || ['', '', '', ''];
	const seg = path.split('/').filter(Boolean).map((s) => {
		let text = s;
		try { text = decodeURIComponent(s); } catch { /* a malformed escape stays as written */ }
		return text.replace(/[\p{Cc}\p{Cf}]/gu, '');
	});
	const at = (s = '') => (s && !s.startsWith('@') ? '@' + s : s);
	switch (link.network) {
		case 'whatsapp':
			if (host === 'wa.me') return '+' + seg[0];
			return `${lang === 'ar' ? 'قناة' : 'channel'} ${seg[1] || ''}`.trim();
		case 'facebook':
			if (seg[0] === 'profile.php') return new URLSearchParams(query || '').get('id') || '';
			return (['people', 'pages', 'p'].includes(seg[0]) ? seg[1] : seg[0]) || '';
		case 'youtube': return (seg[0]?.startsWith('@') ? seg[0] : seg[1]) || '';
		case 'linkedin': return seg[1] || '';
		case 'snapchat': return at(seg[1]);
		default: return at(seg[0]);
	}
}

/** «Instagram — @handle». The account is isolated left-to-right inside an Arabic line. */
export function socialLinkLabel(link: SocialLink, lang: Lang = 'ar'): string {
	const name = NAMES[lang][link.network], account = accountName(link, lang);
	return account ? `${name} — \u2066${account}\u2069` : name;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * One tile per account, as list items; '' when there is nothing to show. `logos` are the
 * addresses the built page carries (components/site/SocialList.astro). The logo is an image
 * of the network's own file, never inlined or recoloured.
 */
export function socialTiles(raw: unknown, logos: SocialLogos, lang: Lang = 'ar'): string {
	return parseSocialLinks(raw).map((link) => {
		const src = logos[link.network];
		if (!src) return '';
		const label = esc(socialLinkLabel(link, lang));
		return `<li><a href="${esc(link.url)}" target="_blank" rel="noopener nofollow" data-social="${link.network}" title="${label}" aria-label="${label}">` +
			`<img src="${esc(src)}" alt="${label}" width="26" height="26" loading="lazy" decoding="async"></a></li>`;
	}).join('');
}

/** The logo addresses printed in a built shell (the generator has no DOM and no bundler). */
export function socialLogosIn(html: string): SocialLogos {
	const out: SocialLogos = {};
	for (const [tag] of html.matchAll(/<img\b[^>]*\sdata-logo="[a-z]+"[^>]*>/g)) {
		const network = /\sdata-logo="([a-z]+)"/.exec(tag)![1], src = /\ssrc="([^"&]+)"/.exec(tag)?.[1];
		if (isNetwork(network) && src) out[network] = src;
	}
	return out;
}
