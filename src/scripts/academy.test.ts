// The page of a guide video sent to a doctor (/v/<code>-<token>): its small rules and its link card.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chapterAt, clock, folded, frameStyle, groupsOf, lasting, openOn, picture, seenOf, videoPath, videosCount } from './site/academy.ts';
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

// ── a whole list ──
test('a list is counted and measured in proper Arabic', () => {
	assert.deepEqual([1, 2, 3, 8, 10, 11, 76, 100, 103].map(videosCount), ['فيديو واحد', 'فيديوهان', '3 فيديوهات', '8 فيديوهات', '10 فيديوهات', '11 فيديو', '76 فيديو', '100 فيديو', '103 فيديوهات']);
	assert.equal(lasting(27780), '7 ساعات و43 دقيقة'); assert.equal(lasting(2820), '47 دقيقة'); assert.equal(lasting(3600), 'ساعة واحدة');
	assert.equal(lasting(7320), 'ساعتان ودقيقتان'); assert.equal(lasting(3660), 'ساعة واحدة ودقيقة واحدة'); assert.equal(lasting(0), '');
});

test('«كل الفيديوهات» stands under its topics; one topic has no heading', () => {
	assert.deepEqual(groupsOf([{ g: 'أ' }, { g: 'أ' }, { g: 'ب' }]), [['أ', [0, 1]], ['ب', [2]]]);
	assert.deepEqual(groupsOf([{}, {}]), [['', [0, 1]]]);
});

test('the search reads Arabic as it is typed', () => {
	assert.equal(folded('  إضافة  مَوعدٍ  للمرضى '), 'اضافه موعد للمرضي');
});

test('what the phone remembers: only what we wrote, and never a film that is not there', () => {
	for (const x of [null, '', '{', '[]', '7', 'null', '{"at":"x","t":-1,"done":"y"}']) assert.deepEqual(seenOf(x), { at: null, t: 0, done: [] });
	assert.deepEqual(seenOf('{"at":7,"t":31,"done":[5,"x",null,6]}'), { at: 7, t: 31, done: [5, 6] });
	const list = [{ n: 5 }, { n: 6 }, { n: 7 }];
	assert.deepEqual(openOn(list, seenOf(null)), { i: 0, t: 0 });
	assert.deepEqual(openOn(list, { at: 6, t: 40, done: [5] }), { i: 1, t: 40 });
	assert.deepEqual(openOn(list, { at: 6, t: 40, done: [5, 6] }), { i: 2, t: 0 }, 'finished: the next one');
	assert.deepEqual(openOn(list, { at: 7, t: 9, done: [7] }), { i: 0, t: 0 }, 'the last is finished: the first not seen');
	assert.deepEqual(openOn(list, { at: 7, t: 9, done: [5, 6, 7] }), { i: 0, t: 0 }, 'all seen: from the top');
	assert.deepEqual(openOn(list, { at: 99, t: 9, done: [5] }), { i: 1, t: 0 }, 'its film left the list');
});

test('the link card of a list', () => {
	const h = videoPage('<head><meta name="viewport" content="x"><title>x</title><meta property="og:title" content="x"></head>', { code: 'AllPro', title: 'كل الفيديوهات', blurb: 'دليل', thumb: 'c/card-all-2c70aa6e.jpg' }, { api: 'https://a' });
	assert.ok(h.includes('<title>كل الفيديوهات | DocSera Pro</title>')); assert.ok(h.includes('/academy/c/card-all-2c70aa6e.jpg"'));
});
