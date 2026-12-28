// What may become a social link on a profile page, what it is called, and the tiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOCIAL_NETWORKS, isSafeSocialUrl, parseSocialLinks, sameSocialLinks, socialLinkLabel, socialLogosIn, socialTiles, type SocialLink } from './site/social-links.ts';

const link = (network: any, url: string): SocialLink => ({ network, url });
const logos = Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, `/_astro/${n}.svg`]));

test('a value that is not a list of links draws nothing and never throws', () => {
	for (const raw of [undefined, null, '', 'junk', 3, true, {}, { instagram: 'https://www.instagram.com/a' }, '[{"network":"x","url":"https://x.com/a"}]']) {
		assert.deepEqual(parseSocialLinks(raw), []);
		assert.equal(socialTiles(raw, logos), '');
	}
	assert.deepEqual(parseSocialLinks([null, undefined, 1, 'x', [], {}, { network: 'x' }, { url: 'https://x.com/a' }, { network: 5, url: 5 },
		{ network: 'x', url: ['https://x.com/a'] }, { network: '__proto__', url: 'https://x.com/a' }, { network: 'constructor', url: 'https://x.com/a' }]), []);
});

test('only https, the network\'s own host written exactly, and a path', () => {
	const bad: [string, string][] = [
		['instagram', 'http://www.instagram.com/a'],
		['instagram', 'javascript:alert(1)'],
		['instagram', 'https://instagram.com/a'],
		['instagram', 'https://www.instagram.com.evil.example/a'],
		['instagram', 'https://evil.example/www.instagram.com/a'],
		['instagram', 'https://user@www.instagram.com/a'],
		['instagram', 'https://www.instagram.com@evil.example/a'],
		['instagram', 'https://www.instagram.com:443/a'],
		['instagram', 'https://WWW.INSTAGRAM.COM/a'],
		['instagram', 'https://www.instagram.com'],
		['instagram', 'https://www.instagram.com//evil'],
		['instagram', 'https://www.instagram.com/a b'],
		['instagram', 'https://www.instagram.com\\@evil.example/a'],
		['instagram', 'https://www.instagram.com/"onmouseover="x'],
		['instagram', ' https://www.instagram.com/a'],
		['instagram', 'https://www.instagram.com/' + 'a'.repeat(200)],
		['facebook', 'https://www.instagram.com/a'],
		['myspace', 'https://myspace.com/a'],
	];
	for (const [network, url] of bad) assert.ok(!isSafeSocialUrl(network, url), url);
	const good: [string, string][] = [
		['facebook', 'https://www.facebook.com/profile.php?id=100063540012345'], ['instagram', 'https://www.instagram.com/a'],
		['whatsapp', 'https://wa.me/963944123456'], ['whatsapp', 'https://whatsapp.com/channel/0029Va'], ['telegram', 'https://t.me/a_b'],
		['youtube', 'https://www.youtube.com/@a'], ['tiktok', 'https://www.tiktok.com/@a'], ['linkedin', 'https://www.linkedin.com/in/a'],
		['x', 'https://x.com/a'], ['snapchat', 'https://www.snapchat.com/add/a'],
	];
	for (const [network, url] of good) assert.ok(isSafeSocialUrl(network, url), url);
});

test('the fixed order, two accounts a network, each address once', () => {
	const got = parseSocialLinks([
		link('snapchat', 'https://www.snapchat.com/add/s'), link('instagram', 'https://www.instagram.com/one'),
		link('instagram', 'https://www.instagram.com/one'), link('instagram', 'https://www.instagram.com/two'),
		link('instagram', 'https://www.instagram.com/three'), link('facebook', 'https://www.facebook.com/f'),
	]);
	assert.deepEqual(got.map((l) => l.url), [
		'https://www.facebook.com/f', 'https://www.instagram.com/one', 'https://www.instagram.com/two', 'https://www.snapchat.com/add/s',
	]);
});

test('a label names the network and the account, left-to-right', () => {
	const of = (network: any, url: string, lang: 'ar' | 'en' = 'en') => socialLinkLabel(link(network, url), lang).replace(/[\u2066\u2069]/g, '');
	assert.equal(socialLinkLabel(link('instagram', 'https://www.instagram.com/dr.a'), 'en'), 'Instagram — \u2066@dr.a\u2069');
	assert.equal(of('instagram', 'https://www.instagram.com/dr.a', 'ar'), 'إنستغرام — @dr.a');
	assert.equal(of('whatsapp', 'https://wa.me/963944123456', 'ar'), 'واتساب — +963944123456');
	assert.equal(of('whatsapp', 'https://whatsapp.com/channel/0029Va', 'ar'), 'واتساب — قناة 0029Va');
	assert.equal(of('facebook', 'https://www.facebook.com/dr.a'), 'Facebook — dr.a');
	assert.equal(of('facebook', 'https://www.facebook.com/profile.php?id=123456'), 'Facebook — 123456');
	assert.equal(of('facebook', 'https://www.facebook.com/people/%D8%B9%D9%8A%D8%A7%D8%AF%D8%A9/123456'), 'Facebook — عيادة');
	assert.equal(of('youtube', 'https://www.youtube.com/@dr'), 'YouTube — @dr');
	assert.equal(of('youtube', 'https://www.youtube.com/channel/UCabc'), 'YouTube — UCabc');
	assert.equal(of('tiktok', 'https://www.tiktok.com/@dr'), 'TikTok — @dr');
	assert.equal(of('linkedin', 'https://www.linkedin.com/company/clinic'), 'LinkedIn — clinic');
	assert.equal(of('x', 'https://x.com/dr'), 'X — @dr');
	assert.equal(of('snapchat', 'https://www.snapchat.com/add/dr'), 'Snapchat — @dr');
	// A broken escape or a hidden direction mark never breaks the label.
	assert.equal(of('facebook', 'https://www.facebook.com/p/a%ZZ'), 'Facebook — a%ZZ');
	assert.equal(of('facebook', 'https://www.facebook.com/p/a%E2%80%AEb'), 'Facebook — ab');
});

test('a tile is a new-tab link that passes nothing on, and nothing in it is unescaped', () => {
	assert.equal(socialTiles([link('x', "https://x.com/a'&<")], logos), '', 'a «<» in an address is refused');
	const tiles = socialTiles([link('x', "https://x.com/a'&b"), link('facebook', 'https://www.facebook.com/p/%22%3E%3Cimg%20src%3Dx%3E')], logos);
	assert.equal((tiles.match(/<li>/g) || []).length, 2);
	assert.equal((tiles.match(/target="_blank" rel="noopener nofollow"/g) || []).length, 2);
	assert.equal((tiles.match(/<img /g) || []).length, 2);
	assert.match(tiles, /href="https:\/\/x\.com\/a&#39;&amp;b"/);
	assert.ok(!tiles.includes('<img src=x>') && tiles.includes('&quot;&gt;&lt;img src=x&gt;'), 'the decoded name is text');
	assert.match(tiles, /<img src="\/_astro\/x\.svg" alt="[^"]+" width="26" height="26" loading="lazy"/);
	// No logo, no tile.
	assert.equal(socialTiles([link('x', 'https://x.com/a')], {}), '');
});

test('the logo addresses are read from the built shell, known networks only', () => {
	assert.deepEqual(socialLogosIn('<template><img data-logo="x" src="/_astro/x.svg" alt data-astro-cid-1><img src="/a.svg" alt><img data-logo="nope" src="/n.svg"></template>'), { x: '/_astro/x.svg' });
});

test('a row is «changed» only when what it draws changes', () => {
	const a = [link('x', 'https://x.com/a')];
	assert.ok(sameSocialLinks(undefined, []));
	assert.ok(sameSocialLinks(a, [{ url: 'https://x.com/a', network: 'x' }]));
	assert.ok(!sameSocialLinks(undefined, a));
	assert.ok(!sameSocialLinks(a, undefined));
});
