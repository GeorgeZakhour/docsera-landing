// The page of a guide video sent to a doctor (/v/<code>-<token>): its small rules and its link card.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chapterAt, clock, frameStyle, picture, videoPath } from './site/academy.ts';
import { videoPage } from './entity-pages.ts';

test('a link is six letters, a dash and ten letters', () => {
	assert.deepEqual(videoPath('/v/rzHKxd-TestTok001'), { code: 'rzHKxd', token: 'TestTok001' });
	assert.deepEqual(videoPath('/v/rzHKxd-TestTok001/'), { code: 'rzHKxd', token: 'TestTok001' });
	for (const p of ['/v/', '/v/rzHKxd', '/v/rzHKxd-short', '/v/rzHKxd-TestTok001/x', '/v/rzHK..-TestTok001', '/x/v/rzHKxd-TestTok001']) assert.equal(videoPath(p), null, p);
});

test('times and chapters', () => {
	assert.equal(clock(0), '0:00'); assert.equal(clock(125.9), '2:05'); assert.equal(clock(3725), '1:02:05');
	assert.equal(chapterAt([0.8, 18.9, 38], 0), 0); assert.equal(chapterAt([0.8, 18.9, 38], 18.9), 1); assert.equal(chapterAt([0.8, 18.9, 38], 999), 2);
	assert.match(frameStyle('a.webp', 5, 17), /400% 500%;background-position:33\.3\d*% 25%/);
	assert.match(frameStyle('a.webp', 1, 3), /400% 100%;background-position:33\.3\d*% 0%/);
});

test('only a path inside our own bucket becomes a picture', () => {
	assert.equal(picture('https://a', 't/23-e8.jpg'), 'https://a/storage/v1/object/public/academy/t/23-e8.jpg');
	for (const p of ['../x', 't/../x', 'https://b/c.jpg', 't/a"b.jpg', '', null, 3]) assert.equal(picture('https://a', p), '');
});

test('the link card carries the title and the picture, escaped, and never a YouTube id', () => {
	const shell = '<head><meta name="viewport" content="x"><title>x</title><meta property="og:title" content="x"></head>';
	const h = videoPage(shell, { code: 'rzHKxd', title: 'نقل "الموعد" <b>', blurb: 'سطر\nثانٍ', thumb: 't/1-a.jpg', yt: 'AAAAAAAAAAA' }, { api: 'https://a' });
	assert.ok(h.includes('<title>نقل &quot;الموعد&quot; &lt;b&gt; | DocSera Pro</title>'));
	assert.ok(h.includes('og:image" content="https://a/storage/v1/object/public/academy/t/1-a.jpg"'));
	assert.ok(h.includes('content="سطر ثانٍ"')); assert.ok(!h.includes('AAAAAAAAAAA'));
	assert.throws(() => videoPage(shell, { code: '../x', title: 'x' }, { api: 'https://a' }));
});
