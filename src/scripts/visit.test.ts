import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventFor, isRobot, isUuid, referrerClass, viewSource } from './site/visit.ts';

const ROBOTS = [
	'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
	'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
	'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)',
	'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
	'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
	'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
	'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
	'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
	'WhatsApp/2.23.20.0 A',
	'TelegramBot (like TwitterBot)',
	'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36',
	'Mozilla/5.0 (Linux; Android 11; moto g power) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
	'curl/8.4.0',
	'',
];
const PEOPLE = [
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
	'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
	'Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.80 (iPhone15,2; iOS 18_1; ar_SY; ar; scale=3.00; 1179x2556; 670000000)',
	'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]',
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
	'Mozilla/5.0 (Linux; Android 13; CUBOT P80 Build/TP1A.220624.014) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
];

test('a crawler, a preview fetcher or a driven browser is a robot', () => {
	for (const ua of ROBOTS) assert.equal(isRobot(ua, false), true, ua || '(empty)');
	assert.equal(isRobot(PEOPLE[0], true), true, 'webdriver');
});

test('a phone or desktop browser, and the in-app browsers, are people', () => {
	for (const ua of PEOPLE) assert.equal(isRobot(ua, false), false, ua);
});

test('the referrer becomes a class, never an address', () => {
	const own = 'docsera.app';
	const cases: [string, string][] = [
		['https://www.google.com/', 'google'],
		['https://www.google.de/search?q=x', 'google'],
		['https://www.google.com.sa/', 'google'],
		['android-app://com.google.android.googlequicksearchbox/', 'google'],
		['https://www.bing.com/search?q=x', 'bing'],
		['https://yandex.com/search/?text=x', 'yandex'],
		['https://duckduckgo.com/', 'duckduckgo'],
		['https://l.instagram.com/?u=x', 'instagram'],
		['https://lm.facebook.com/l.php', 'facebook'],
		['https://wa.me/', 'whatsapp'],
		['https://t.me/x', 'telegram'],
		['https://chatgpt.com/', 'ai'],
		['https://www.perplexity.ai/search/x', 'ai'],
		['https://gemini.google.com/app', 'ai'],
		['https://docsera.app/pro/', 'direct'],
		['https://my.docsera.app/', 'direct'],
		['', 'direct'],
		['https://example.org/', 'other'],
		['https://notgoogle.com.evil.example/', 'other'],
		['not a url', 'other'],
	];
	for (const [ref, cls] of cases) assert.equal(referrerClass(ref, own), cls, ref || '(empty)');
});

test('the source is the ?s= tag or web', () => {
	assert.equal(viewSource('?s=qr'), 'qr');
	assert.equal(viewSource('?s=share&x=1'), 'share');
	assert.equal(viewSource('?s=QR!'), 'web');
	assert.equal(viewSource('?s=all'), 'web');
	assert.equal(viewSource(''), 'web');
	assert.equal(viewSource('?x=1'), 'web');
});

test('an event carries the id under the app\'s key, and is not built for a bad id', () => {
	const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
	assert.equal(isUuid(id), true);
	assert.deepEqual(eventFor('doctor_profile_viewed', 'doctor_id', id, { source: 'web', ref: 'google', surface: 'landing' }), {
		name: 'doctor_profile_viewed',
		properties: { source: 'web', ref: 'google', surface: 'landing', doctor_id: id },
	});
	for (const bad of [undefined, null, '', 'x2', 'DD9A3A91', id.toUpperCase(), id + ' ', 42, "'; drop"]) {
		assert.equal(eventFor('doctor_profile_viewed', 'doctor_id', bad, {}), null, String(bad));
	}
});
