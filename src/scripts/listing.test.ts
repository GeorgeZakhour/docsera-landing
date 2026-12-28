import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listings, listingsOf, searchNoun, segment } from './site/listing-data.ts';

const doc = (token: string, o: Record<string, any> = {}) => ({
	id: token, public_token: token, title: 'د.', first_name: 'اسم', last_name: token, gender: 'ذكر',
	specialty: 'طب الأسنان', specialty_key: 'dentistry', address: { city: 'دمشق', neighborhood: 'القصور', street: 'شارع' },
	opening_hours: { sat: [{ from: '09:00', to: '14:00' }] }, ...o,
});

// The shapes of the public doctors on the day this was written.
const DOCTORS = [
	doc('A1', { address: { city: 'دمشق', neighborhood: 'القصاع' } }),
	doc('A2', { gender: 'أنثى' }),
	doc('A3'),
	doc('A4', { gender: 'أنثى', address: { city: 'دمشق', neighborhood: ' حي القصُور ' } }),
	doc('A5', { address: { city: 'دمشق', neighborhood: 'المزرعة' }, opening_hours: { fri: [{ from: '10:00', to: '13:00' }] } }),
	doc('A6', { address: { city: 'دمشق', neighborhood: 'شارع بغداد' } }),
	doc('B1', { gender: 'أنثى', specialty: 'تقويم الأسنان', specialty_key: 'orthodontics', address: { city: 'ريف دمشق', neighborhood: 'جرمانا' } }),
	doc('B2', { address: { city: 'ريف دمشق', neighborhood: '' } }),
];

test('a segment folds the spellings of one place together and can never leave its folder', () => {
	assert.equal(segment('القصور'), 'القصور');
	assert.equal(segment('  حي القصُور '), 'القصور');
	assert.equal(segment('القصـــور'), 'القصور');
	assert.equal(segment('شارع بغداد'), 'شارع-بغداد');
	assert.equal(segment('أبو رمانة'), 'ابو-رمانة');
	assert.equal(segment('المزّة / فيلات غربية'), 'المزة-فيلات-غربية');
	assert.equal(segment('../x'), 'x');
	assert.equal(segment('a/b.html'), 'a-b-html');
	assert.equal(segment('  '), '');
	assert.equal(segment(null), '');
	for (const s of ['../../etc', 'a/b', '%2e%2e', 'x?y#z', 'ا\u0000ب']) assert.ok(!/[/.?#%\u0000]/.test(segment(s)), s);
});

test('the words people type for a specialty', () => {
	assert.equal(searchNoun('dentistry', 'طب الأسنان'), 'دكتور أسنان');
	assert.equal(searchNoun('orthodontics', 'تقويم الأسنان'), 'دكتور تقويم أسنان');
	assert.equal(searchNoun('something_new', 'طب النوم'), 'طب النوم');
});

test('exactly the pages the doctors support', () => {
	const all = listings(DOCTORS);
	const paths = all.map((l) => decodeURI(l.path));
	assert.deepEqual(paths, [
		'/doctors/',
		'/doctors/تقويم-الاسنان/',
		'/doctors/تقويم-الاسنان/ريف-دمشق/',
		'/doctors/تقويم-الاسنان/ريف-دمشق/جرمانا/',
		'/doctors/تقويم-الاسنان/ريف-دمشق/دكتورة/',
		'/doctors/طب-الاسنان/',
		'/doctors/طب-الاسنان/دمشق/',
		'/doctors/طب-الاسنان/دمشق/الجمعة/',
		'/doctors/طب-الاسنان/دمشق/القصاع/',
		'/doctors/طب-الاسنان/دمشق/القصور/',
		'/doctors/طب-الاسنان/دمشق/المزرعة/',
		'/doctors/طب-الاسنان/دمشق/دكتورة/',
		'/doctors/طب-الاسنان/دمشق/شارع-بغداد/',
		'/doctors/طب-الاسنان/ريف-دمشق/',
	]);
	const at = (p: string) => all.find((l) => l.path === p)!;
	// One neighbourhood typed three ways is one page with its three doctors.
	assert.deepEqual(at('/doctors/طب-الاسنان/دمشق/القصور/').doctors.map((d) => d.public_token), ['A2', 'A3', 'A4']);
	assert.equal(at('/doctors/طب-الاسنان/دمشق/القصور/').h1, 'دكتور أسنان في القصور');
	assert.equal(at('/doctors/طب-الاسنان/دمشق/').title, 'دكتور أسنان في دمشق — العنوان، رقم العيادة والحجز | DocSera');
	assert.deepEqual(at('/doctors/طب-الاسنان/دمشق/').doctors.map((d) => d.public_token), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
	assert.deepEqual(at('/doctors/طب-الاسنان/دمشق/دكتورة/').doctors.map((d) => d.public_token), ['A2', 'A4']);
	assert.equal(at('/doctors/طب-الاسنان/دمشق/دكتورة/').h1, 'دكتورة أسنان في دمشق');
	assert.deepEqual(at('/doctors/طب-الاسنان/دمشق/الجمعة/').doctors.map((d) => d.public_token), ['A5']);
	// No neighbourhood → the city page only.
	assert.deepEqual(at('/doctors/طب-الاسنان/ريف-دمشق/').doctors.map((d) => d.public_token), ['B2']);
	assert.deepEqual(at('/doctors/طب-الاسنان/').doctors.length, 7);
	assert.equal(at('/doctors/').doctors.length, 0);
	// The crumbs lead from the hub to the page itself.
	assert.deepEqual(at('/doctors/طب-الاسنان/دمشق/القصور/').crumbs.map((c) => c.name), ['الأطباء', 'طب الأسنان', 'دمشق', 'القصور']);
});

test('every link on a page leads to a page that exists, and never to itself', () => {
	const all = listings(DOCTORS), known = new Set(all.map((l) => l.path));
	for (const l of all) {
		for (const c of l.crumbs) assert.ok(known.has(c.path), `${l.path} → ${c.path}`);
		for (const g of l.siblings) {
			assert.ok(g.links.length > 0, `${l.path}: empty group «${g.heading}»`);
			for (const s of g.links) {
				assert.ok(known.has(s.path), `${l.path} → ${s.path}`);
				assert.notEqual(s.path, l.path);
			}
		}
		assert.match(l.path, /^\/doctors\/([^/.]+\/)*$/);
	}
});

test('no page counts doctors or ranks them', () => {
	for (const l of listings(DOCTORS)) {
		for (const s of [l.title, l.h1, l.description, l.lead, ...l.siblings.flatMap((g) => [g.heading, ...g.links.map((x) => x.name)])]) {
			assert.ok(!/[0-9٠-٩]/.test(s), s);
			assert.ok(!/أفضل|افضل|أشطر|اشطر|أحسن|أشهر/.test(s), s);
		}
	}
});

test('a doctor with no specialty, no city or a hostile address is placed safely', () => {
	const all = listings([
		doc('N1', { specialty: '', specialty_key: '' }),
		doc('N2', { address: null }),
		doc('N3', { address: '{"city":"دمشق","neighborhood":"../../etc"}' }),
		doc('N4', { address: { city: 'دمشق', neighborhood: 'دمشق' } }),
		doc('N5', { address: { city: 'دمشق', neighborhood: 'الجمعة' } }),
	]);
	const paths = all.map((l) => l.path);
	assert.deepEqual(paths, ['/doctors/', '/doctors/طب-الاسنان/', '/doctors/طب-الاسنان/دمشق/', '/doctors/طب-الاسنان/دمشق/etc/']);
	assert.ok(!all.some((l) => l.doctors.some((d) => d.public_token === 'N1')));
	assert.ok(paths.every((p) => !p.includes('undefined') && !p.includes('..') && !p.includes('//')));
	// N2 has no city: on the specialty page only. N4's neighbourhood is the city; N5's would shadow the Friday page.
	const spec = all.find((l) => l.path === '/doctors/طب-الاسنان/')!;
	assert.deepEqual(spec.doctors.map((d) => d.public_token), ['N2', 'N3', 'N4', 'N5']);
});

test('nothing public → the hub alone', () => {
	assert.deepEqual(listings([]).map((l) => l.path), ['/doctors/']);
});

test('the way up from a profile: his city page, then his neighbourhood page', () => {
	const all = listings(DOCTORS);
	assert.deepEqual(listingsOf(DOCTORS[3], all).map((l) => l.path), ['/doctors/طب-الاسنان/دمشق/', '/doctors/طب-الاسنان/دمشق/القصور/']);
	assert.deepEqual(listingsOf(DOCTORS[7], all).map((l) => l.path), ['/doctors/طب-الاسنان/ريف-دمشق/']);
	assert.deepEqual(listingsOf({}, all), []);
});
