// The profile-page generator's pure half. The real shells are covered by
// `entity-pages --check` (run by the image build); here a small shell with the same
// markers proves the rules: what is written, what is escaped, what never leaves a row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TemplateError, centerPage, doctorHead, doctorPage, listingPage, listings, profilesSitemap, teamsByCenter } from './entity-pages.ts';
import { centerHeadText, cleanLatinName, contactNumbers, doctorHeadText, doctorLatinName, isValidLatinName } from './site/profile-data.ts';
import { SOCIAL_NETWORKS } from './site/social-links.ts';

const o = { api: 'https://api.example' };
const HEAD = '<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><meta name="description" content="generic"><meta property="og:title" content="generic"><meta name="twitter:card" content="summary_large_image"><title>generic</title></head>';
const SHARED = '<article data-sec="bio" hidden><p class="bio" data-bio></p><button data-bio-more hidden>more</button></article>' +
	'<article data-sec="hours" hidden><dl data-week></dl></article>' +
	'<article data-sec="services" hidden><ul class="svc" data-services></ul><button data-svc-more hidden>all</button></article>' +
	'<article data-sec="langs" hidden><div data-langs></div></article><a data-map-link href="#" hidden>map</a>' +
	'<article data-sec="call" hidden><ul data-phones></ul><a data-call href="#">call</a></article>' +
	'<article data-sec="social" hidden><ul class="social" data-social-list></ul><template data-social-logos>' +
	SOCIAL_NETWORKS.map((n) => `<img data-logo="${n}" src="/_astro/${n}.hash.svg" alt>`).join('') + '</template></article>';
const STATES = '<div data-state="loading"><p>loading</p></div>';
const MSGS = '<div data-state="not-found" hidden><h1>none</h1></div><div data-state="invalid" hidden><h1>bad</h1></div>';
const DOCTOR_SHELL = `<html>${HEAD}<body>${STATES}<div data-state="doctor" hidden><h1><span data-hx-lead>x</span><b data-hx-name>x</b></h1><p data-hx-sub></p>` +
	'<span data-book-label>x</span><span data-book-label>x</span><h2 data-end-title>x</h2><div class="cd is-loading">' +
	'<img data-doctor-image alt=""><i data-doctor-tick hidden></i><h2 data-doctor-name></h2><p dir="ltr" lang="en" data-doctor-latin hidden><span data-doctor-latin-t></span></p><p data-doctor-specialty></p>' +
	'<p data-doctor-card-place hidden><span data-doctor-card-place-t></span></p><b data-cd-back-name></b></div>' +
	`<article data-sec="place" hidden><b data-doctor-clinic></b><span data-doctor-address-text></span></article>${SHARED}` +
	`<article data-sec="prices" hidden><dl data-prices></dl></article><article data-sec="faqs" hidden><div data-faqs></div></article><p data-intro hidden></p></div>${MSGS}</body></html>`;
const CENTER_SHELL = `<html>${HEAD}<body>${STATES}<div data-state="center" hidden><h1><span data-hx-lead>x</span><b data-hx-name>x</b></h1><p data-hx-sub></p>` +
	'<span data-book-label>x</span><h2 data-end-title>x</h2><div class="cd is-loading"><img data-center-image alt=""><span data-center-type></span>' +
	'<h2 data-center-name></h2><p data-center-card-place hidden><span data-center-card-place-t></span></p><b data-cd-back-name></b></div>' +
	'<article data-sec="team" hidden><div class="tm-row" data-team></div></article>' +
	'<article data-sec="specialties" hidden><ul data-list-specialties></ul></article><article data-sec="insurance" hidden><ul data-list-insurance></ul></article>' +
	'<article data-sec="facilities" hidden><ul data-list-facilities></ul></article>' +
	`<article data-sec="place" hidden><b data-place-name></b><span data-place-addr></span><small data-place-details hidden></small></article>${SHARED}</div>${MSGS}</body></html>`;

const doctor = {
	id: 'd1', public_token: 'TOKEN123', title: 'د.', first_name: 'سامي', last_name: 'النجار', gender: 'ذكر',
	specialty: 'طب الأسنان', specialty_key: 'dentistry', clinic: 'عيادة النجار', doctor_image: 'u 1/profile/p.jpg',
	address: { city: 'دمشق', street: 'شارع بغداد', neighborhood: 'القصور' }, location: { lat: 33.5, lng: 36.3 },
	profile_description: { parts: [{ delta: [{ insert: 'خبرة عشرين عاماً\n' }] }] },
	opening_hours: { sat: [{ from: '09:00', to: '14:00' }], fri: [] },
	offered_services: { 'زراعة': '', 'تبييض': '' }, languages: ['ar', 'en'],
	is_bookable_subscription: true, verification_status: 'verified',
	// A view that one day exposes more must not reach static HTML through this module.
	contact_mobile: '00963900000000', email: 'x@example.com', phone_number: '0999', referral_code: 'REF1',
};

test('a doctor page carries his own head, words and row', () => {
	const html = doctorPage(DOCTOR_SHELL, doctor, o);
	assert.match(html, /<title>د\. سامي النجار — طب الأسنان، دمشق \| DocSera<\/title>/);
	assert.match(html, /<link rel="canonical" href="https:\/\/docsera\.app\/doctor\/TOKEN123">/);
	assert.match(html, /<meta property="og:url" content="https:\/\/docsera\.app\/doctor\/TOKEN123">/);
	assert.ok(!html.includes('generic'), 'the shell\'s generic head is gone');
	assert.match(html, /<b data-hx-name>د\. سامي النجار<\/b>/);
	assert.match(html, /<p class="bio" data-bio>خبرة عشرين عاماً<\/p>/);
	assert.match(html, /<dt>السبت<\/dt><dd>9:00 ص – 2:00 م<\/dd>/);
	assert.match(html, /<dt>الجمعة<\/dt><dd>مغلق<\/dd>/);
	assert.match(html, /<li>.*زراعة<\/li><li>.*تبييض<\/li>/);
	assert.match(html, /<span>العربية<\/span><span>الإنجليزية<\/span>/);
	assert.match(html, /src="https:\/\/api\.example\/storage\/v1\/object\/public\/doctor\/u%201\/profile\/p\.jpg"/);
	assert.match(html, /<div data-state="doctor">/);
	assert.ok(!/data-state="(loading|not-found|invalid)"/.test(html), 'only the profile state is in a page that exists');
	assert.equal((html.match(/<h1/g) || []).length, 1);
	assert.match(html, /class="cd is-ready"/);
	assert.match(html, /<script type="application\/json" id="entity-data">/);
});

test('the clinic\'s public number is on the page; the sign-in phone, the e-mail and the referral code never are', () => {
	const html = doctorPage(DOCTOR_SHELL, { ...doctor, contact_phones: [{ city_code: '011', number: '4412345' }], contact_email: 'c@example.com' }, o);
	assert.match(html, /<article data-sec="call">/);
	assert.match(html, /<a data-call href="tel:\+963900000000">/);
	assert.match(html, /<li><a href="tel:\+963900000000" dir="ltr">0900 000 000<\/a><span>موبايل<\/span><\/li><li><a href="tel:\+963114412345" dir="ltr">011 441 2345<\/a><span>هاتف العيادة<\/span><\/li>/);
	assert.match(html, /"telephone":"\+963900000000"/);
	for (const secret of ['x@example.com', 'c@example.com', '0999', 'REF1', 'phone_number', 'contact_email']) assert.ok(!html.includes(secret), secret);
	const none = doctorPage(DOCTOR_SHELL, { ...doctor, contact_mobile: '', contact_phones: [] }, o);
	assert.match(none, /<article data-sec="call" hidden>/);
	assert.ok(!none.includes('telephone'));
});

test('a number as it is stored becomes one a phone can dial', () => {
	const one = (row: any, entity: 'doctor' | 'center' = 'doctor') => contactNumbers(row, entity);
	const mobile = { text: '0944 123 456', tel: '+963944123456', kind: 'mobile' };
	assert.deepEqual(one({ contact_mobile: '00963944123456' }), [mobile]);
	assert.deepEqual(one({ contact_mobile: '0944123456' }), [mobile]);
	assert.deepEqual(one({ contact_mobile: '+963 944 123 456' }), [mobile]);
	const land = { text: '011 441 2345', tel: '+963114412345', kind: 'landline' };
	assert.deepEqual(one({ contact_phones: [{ city_code: '011', number: '4412345' }] }), [land]);
	assert.equal(one({ contact_phones: [{ city_code: '', number: '0114412345' }] })[0].tel, land.tel);
	assert.deepEqual(one({ contact_phones: '[{"city_code":"011","number":"4412345"}]' }), [land]);
	// The same number twice is one; a mobile typed among the landlines is a mobile.
	assert.deepEqual(one({ contact_mobile: '00963944123456', contact_phones: [{ city_code: '', number: '0944123456' }, { city_code: '011', number: '4412345' }] }), [mobile, land]);
	// Nothing dialable → nothing.
	assert.deepEqual(one({ contact_mobile: 'abc', contact_phones: [{ number: '' }, { number: '123' }, null, 'x'] }), []);
	assert.deepEqual(one({}), []);
	// The sign-in number is never read.
	assert.deepEqual(one({ phone_number: '00963944123456' }), []);
	assert.deepEqual(one({ phone_number: '00963944123456' }, 'center'), []);
	assert.deepEqual(one({ mobile_number: '0944123456', phones: [{ city_code: '011', number: '4412345' }] }, 'center'), [mobile, land]);
	assert.equal(one({ contact_phones: Array.from({ length: 9 }, (_, i) => ({ city_code: '011', number: '441234' + i })) }).length, 4);
});

test('a row cannot break out of the page', () => {
	const evil = { ...doctor, first_name: '</script><script>alert(1)</script>', clinic: '"><img src=x onerror=alert(1)>', offered_services: ['<b>x</b>'], profile_description: '</title><script>1</script>' };
	const html = doctorPage(DOCTOR_SHELL, evil, o);
	assert.ok(!html.includes('<script>alert(1)'), 'no script from a name');
	assert.ok(!html.includes('<img src=x'), 'no tag from a clinic name');
	assert.ok(!html.includes('<b>x</b>'), 'no tag from a service');
	assert.ok(!html.includes('</title><script>'), 'no tag from a bio');
	// The embedded row and the schema.org block still parse, and hold the text as text.
	const data = JSON.parse(/<script type="application\/json" id="entity-data">([\s\S]*?)<\/script>/.exec(html)![1]);
	assert.equal(data.doctor.first_name, evil.first_name);
	const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]);
	assert.ok(ld['@graph'][0].name.includes('alert(1)'));
});

test('schema.org: a dentist with his hours, a physician otherwise; midnight is 23:59', () => {
	const ld = doctorHead({ ...doctor, opening_hours: { mon: [{ from: '10:00', to: '24:00' }] } }, o).ld['@graph'][0];
	assert.equal(ld['@type'], 'Dentist');
	assert.deepEqual(ld.openingHoursSpecification, [{ '@type': 'OpeningHoursSpecification', dayOfWeek: 'https://schema.org/Monday', opens: '10:00', closes: '23:59' }]);
	assert.deepEqual(ld.address, { '@type': 'PostalAddress', streetAddress: 'شارع بغداد، القصور', addressLocality: 'دمشق', addressCountry: 'SY' });
	assert.equal(doctorHead({ ...doctor, specialty: 'طب القلب', specialty_key: 'cardiology' }, o).ld['@graph'][0]['@type'], 'Physician');
	assert.equal(doctorHead({ ...doctor, title: 'أ.', specialty: 'علاج فيزيائي', specialty_key: 'physiotherapy' }, o).ld['@graph'][0]['@type'], 'MedicalBusiness');
});

test('the description lists only what the profile has, and never promises a booking it cannot take', () => {
	assert.equal(doctorHeadText(doctor).description, 'ملف د. سامي النجار على DocSera — طب الأسنان في دمشق: رقم العيادة، العنوان، ساعات العمل، الخدمات المقدمة، وحجز المواعيد.');
	const bare = doctorHeadText({ public_token: 'T', first_name: 'سامي', is_bookable_subscription: false });
	assert.equal(bare.title, 'سامي | DocSera');
	assert.equal(bare.description, 'ملف سامي على DocSera.');
	assert.ok(!doctorHeadText({ ...doctor, is_bookable_subscription: false }).description.includes('حجز'));
});

test('an empty profile still makes a page; a bad token makes none', () => {
	const html = doctorPage(DOCTOR_SHELL, { public_token: 'T1' }, o);
	assert.match(html, /<article data-sec="bio" hidden>/);
	assert.match(html, /<b data-hx-name>طبيب<\/b>/);
	assert.throws(() => doctorPage(DOCTOR_SHELL, { public_token: '../etc' }, o));
	assert.throws(() => doctorPage(DOCTOR_SHELL, {}, o));
});

test('a shell that lost a place the generator fills is refused', () => {
	assert.throws(() => doctorPage(DOCTOR_SHELL.replace(' data-hx-name', ''), doctor, o), TemplateError);
	assert.throws(() => doctorPage(DOCTOR_SHELL.replace('<div data-state="doctor" hidden>', '<div data-state="doctor">'), doctor, o), TemplateError);
});

test('a centre page: its team as links, bookable through its doctors', () => {
	const center = { id: 'c-1', name: 'مركز الشام', type: 'medical_center', address: { city: 'دمشق', street: 'المزة', details: 'جانب الحديقة' }, specialties: ['أسنان'] };
	const team = teamsByCenter([{ center_id: 'c-1', doctor_id: 'd1', kind: 'member', opening_hours: null }, { center_id: 'c-1', doctor_id: 'gone' }, { center_id: 'c-1', doctor_id: 'd1' }], [doctor]).get('c-1')!;
	assert.equal(team.length, 1);
	const html = centerPage(CENTER_SHELL, center, team, o);
	assert.match(html, /<title>مركز الشام — مركز طبي، دمشق \| DocSera<\/title>/);
	assert.match(html, /<a class="tc" href="\/doctor\/TOKEN123">/);
	assert.match(html, /<div class="tm-row solo" data-team>/);
	assert.match(html, /<span data-hx-lead>احجز موعدك في<\/span>/);
	assert.match(html, /<small data-place-details>جانب الحديقة<\/small>/);
	// A one-doctor practice shows that doctor's hours.
	assert.match(html, /<dt>السبت<\/dt><dd>9:00 ص – 2:00 م<\/dd>/);
	assert.ok(centerHeadText(center, team).description.includes('الفريق الطبي'));
	const alone = centerPage(CENTER_SHELL, center, [], o);
	assert.match(alone, /<span data-hx-lead>تعرّف على<\/span>/);
	assert.match(alone, /<article data-sec="team" hidden>/);
});

test('the sitemap names every profile once, with its last change', () => {
	const xml = profilesSitemap([{ ...doctor, last_updated: '2026-10-26T09:03:38+00:00' }], [{ id: 'c-1', updated_at: null }]);
	assert.match(xml, /<url><loc>https:\/\/docsera\.app\/doctor\/TOKEN123<\/loc><lastmod>2026-10-26<\/lastmod><\/url>/);
	assert.match(xml, /<url><loc>https:\/\/docsera\.app\/center\/c-1<\/loc><\/url>/);
});

// ----- Listing pages -------------------------------------------------------------------------
const LISTING_SHELL = `<html>${HEAD}<body><main class="ls" data-listing><nav data-crumbs></nav><h1 data-h1>x</h1><p data-lead>x</p>` +
	'<div data-qa hidden></div><div class="ls-list" data-list hidden></div><div class="ls-more" data-siblings hidden></div></main></body></html>';
const second = { ...doctor, id: 'd2', public_token: 'TOKEN456', first_name: 'ريم', last_name: 'الحلبي', gender: 'أنثى', contact_mobile: '00963911111111' };

test('a listing page: its own head, a card and a link per doctor, the pages around it, and no count', () => {
	const pages = listings([doctor, second]);
	const area = pages.find((l) => l.kind === 'area')!;
	const html = listingPage(LISTING_SHELL, area, o);
	assert.match(html, /<title>دكتور أسنان في القصور، دمشق — العنوان، رقم العيادة والحجز \| DocSera<\/title>/);
	assert.ok(html.includes(`<link rel="canonical" href="https://docsera.app${encodeURI(area.path)}">`), 'canonical, percent-encoded');
	assert.match(html, /<meta property="og:type" content="website">/);
	assert.match(html, /<main class="ls" data-listing data-kind="area">/);
	assert.match(html, /<h1 data-h1>دكتور أسنان في القصور<\/h1>/);
	assert.equal((html.match(/class="lc" href="\/doctor\/TOKEN123"/g) || []).length, 1);
	assert.equal((html.match(/class="lc" href="\/doctor\/TOKEN456"/g) || []).length, 1);
	assert.match(html, /<b>د\. سامي النجار<\/b><span>طب الأسنان<\/span>/);
	assert.match(html, /<div class="ls-list" data-list>/);
	assert.match(html, /<b aria-current="page">القصور<\/b>/);
	assert.ok(html.includes(`<a href="${encodeURI('/doctors/طب-الاسنان/دمشق/')}">`), 'the way up to the city');
	const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]);
	assert.deepEqual(ld['@graph'][0].mainEntity.itemListElement.map((x: any) => x.url), ['https://docsera.app/doctor/TOKEN123', 'https://docsera.app/doctor/TOKEN456']);
	assert.deepEqual(ld['@graph'][1].itemListElement.map((x: any) => x.name), ['DocSera', 'الأطباء', 'طب الأسنان', 'دمشق', 'القصور']);
	// The words a visitor reads never count the doctors; no contact detail of any kind is on a listing.
	const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
	assert.ok(!/[0-9٠-٩]/.test(visible), 'a digit in the visible words');
	for (const secret of ['963900000000', '963911111111', 'x@example.com', '0999', 'REF1', 'tel:']) assert.ok(!html.includes(secret), secret);
});

test('the hub lists the pages and no doctor; a row cannot break out of a listing', () => {
	const pages = listings([doctor, { ...second, first_name: '<img src=x onerror=1>', clinic: '"><script>alert(1)</script>' }]);
	const hub = listingPage(LISTING_SHELL, pages.find((l) => l.kind === 'hub')!, o);
	assert.match(hub, /<div class="ls-list" data-list hidden>/);
	assert.match(hub, /<div class="ls-more" data-siblings><section><h2>طب الأسنان<\/h2>/);
	const city = listingPage(LISTING_SHELL, pages.find((l) => l.kind === 'city')!, o);
	assert.ok(!city.includes('<img src=x') && !city.includes('<script>alert'));
});

test('a doctor\'s page names the listing pages above it in its breadcrumb data only', () => {
	const pages = listings([doctor]);
	const html = doctorPage(DOCTOR_SHELL, doctor, { ...o, listings: pages });
	const crumb = doctorHead(doctor, { ...o, listings: pages }).ld['@graph'][2];
	assert.deepEqual(crumb.itemListElement.map((x: any) => x.name), ['DocSera', 'الأطباء', 'طب الأسنان', 'دمشق', 'القصور', 'د. سامي النجار']);
	assert.equal(crumb.itemListElement[4].item, 'https://docsera.app' + encodeURI('/doctors/طب-الاسنان/دمشق/القصور/'));
	assert.ok(!/href="\/doctors\//.test(html), 'his page links to no listing of other doctors');
	assert.deepEqual(doctorHead(doctor, o).ld['@graph'][2].itemListElement.map((x: any) => x.name), ['DocSera', 'د. سامي النجار']);
});

test('the sitemap also names every listing page, percent-encoded', () => {
	const pages = listings([doctor]);
	const xml = profilesSitemap([doctor], [], pages);
	for (const l of pages) assert.ok(xml.includes(`<loc>https://docsera.app${encodeURI(l.path)}</loc>`), l.path);
	assert.ok(!/[\u0600-\u06FF]/.test(xml), 'no raw Arabic in the sitemap');
});

// ----- Social accounts -----------------------------------------------------------------------
const embedded = (html: string) => JSON.parse(/<script type="application\/json" id="entity-data">([\s\S]*?)<\/script>/.exec(html)![1]);

test('the social accounts are on both profile pages and in their rows, safe ones only', () => {
	const social_links = [
		{ network: 'instagram', url: 'https://www.instagram.com/clinic' },
		{ network: 'facebook', url: 'https://evil.example/clinic' },
		{ network: 'x', url: 'https://x.com/clinic', note: 'extra' },
	];
	const doctorHtml = doctorPage(DOCTOR_SHELL, { ...doctor, social_links }, o);
	const centerHtml = centerPage(CENTER_SHELL, { id: 'c-1', name: 'مركز', social_links }, [{ ...doctor, social_links }], o);
	const safe = [{ network: 'instagram', url: 'https://www.instagram.com/clinic' }, { network: 'x', url: 'https://x.com/clinic' }];
	for (const html of [doctorHtml, centerHtml]) {
		assert.match(html, /<article data-sec="social">/);
		assert.match(html, /<a href="https:\/\/www\.instagram\.com\/clinic" target="_blank" rel="noopener nofollow" data-social="instagram"/);
		assert.match(html, /<img src="\/_astro\/x\.hash\.svg"/);
		assert.ok(!html.includes('evil.example'));
		assert.ok(!html.includes('sameAs'), 'not in the schema.org data');
	}
	assert.deepEqual(embedded(doctorHtml).doctor.social_links, safe);
	assert.deepEqual(embedded(centerHtml).center.social_links, safe);
	assert.ok(!('social_links' in embedded(centerHtml).team[0]), 'a team card does not carry them');
	// The sign-in phone and every e-mail still never reach the page.
	for (const secret of ['x@example.com', '0999', 'REF1', 'phone_number']) assert.ok(!doctorHtml.includes(secret), secret);
});

test('no accounts, no card; a value that is not a list draws nothing', () => {
	for (const social_links of [undefined, null, [], { instagram: 'https://www.instagram.com/x' }, 'junk', 7]) {
		const html = doctorPage(DOCTOR_SHELL, { ...doctor, social_links }, o);
		assert.match(html, /<article data-sec="social" hidden>/);
		assert.match(html, /<ul class="social" data-social-list><\/ul>/);
	}
});

test('a shell without a logo for a stored network is refused', () => {
	const row = { ...doctor, social_links: [{ network: 'x', url: 'https://x.com/clinic' }] };
	assert.throws(() => doctorPage(DOCTOR_SHELL.replace('data-logo="x"', 'data-logo="gone"'), row, o), TemplateError);
});

// ----- Prices, questions, services -----------------------------------------------------------
test('prices and questions are on the doctor\'s page word for word, in its data, and cannot break out', () => {
	const html = doctorPage(DOCTOR_SHELL, {
		...doctor,
		pricing: [{ service: 'زراعة سن', amount: '١٥٠٠٠٠', currency: 'SYP' }, { service: 'معاينة', amount: 'تبدأ من 50', currency: 'USD' }, { service: '', amount: '5', currency: 'USD' }, { service: 'بلا سعر', amount: '' }],
		faqs: { 'هل التبييض آمن؟': '<b>نعم</b> عند طبيب مختص', 'سؤال بلا جواب': '' },
	}, o);
	assert.match(html, /<article data-sec="prices"><dl data-prices><div><dt>زراعة سن<\/dt><dd>150,000 ل\.س<\/dd><\/div><div><dt>معاينة<\/dt><dd>تبدأ من 50 دولار<\/dd><\/div><\/dl>/);
	assert.match(html, /<article data-sec="faqs"><div data-faqs><details><summary>هل التبييض آمن؟<\/summary><p>&lt;b&gt;نعم&lt;\/b&gt; عند طبيب مختص<\/p><\/details><\/div>/);
	const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1])['@graph'];
	// Only a plain number is stated as a price to a search engine.
	assert.deepEqual(graph[0].makesOffer, [{ '@type': 'Offer', name: 'زراعة سن', price: 150000, priceCurrency: 'SYP' }]);
	assert.equal(graph[1].hasPart.length, 1);
	assert.equal(graph[1].hasPart[0].acceptedAnswer.author['@id'], graph[0]['@id']);
	assert.match(doctorHeadText({ ...doctor, pricing: [{ service: 'معاينة', amount: '10', currency: 'USD' }] }).description, /أسعار الخدمات/);

	const none = doctorPage(DOCTOR_SHELL, doctor, o);
	assert.match(none, /data-sec="prices" hidden/);
	assert.match(none, /data-sec="faqs" hidden/);
	assert.doesNotMatch(doctorHeadText(doctor).description, /أسعار/);
});

test('an orthopaedist or an endocrinologist is not typed as a dentist', () => {
	const type = (d: any) => (doctorHead(d, o).ld as any)['@graph'][0]['@type'];
	assert.equal(type(doctor), 'Dentist');
	assert.equal(type({ ...doctor, specialty: 'تقويم الأسنان', specialty_key: 'orthodontics' }), 'Dentist');
	assert.equal(type({ ...doctor, specialty: 'جراحة عظمية', specialty_key: 'orthopedics' }), 'Physician');
	assert.equal(type({ ...doctor, specialty: 'غدد صم', specialty_key: 'endocrinology' }), 'Physician');
});

test('a service page: the clinic\'s own wording and stated price under its card, and never a count', () => {
	const pages = listings([doctor, { ...second, offered_services: { 'زراعة وتجميل الاسنان': '' }, pricing: [{ service: 'زراعة سن واحد', amount: '300', currency: 'USD' }] }]);
	const page = pages.find((l) => l.path === '/doctors/خدمات/زراعة-الاسنان/دمشق/')!;
	assert.equal(page.kind, 'service-city');
	assert.equal(page.title, 'زراعة الأسنان في دمشق — العيادات، العناوين، الأسعار والحجز | DocSera');
	const html = listingPage(LISTING_SHELL, page, o);
	assert.match(html, /<i>من خدمات العيادة: زراعة<\/i>/);
	assert.match(html, /<i>من خدمات العيادة: زراعة وتجميل الاسنان<\/i><i>زراعة سن واحد: 300 دولار<\/i>/);
	assert.match(html, /"ItemList"/);
	assert.match(html, /data-id="d2"/);
	// One city: the country has no page of its own for the service; the services have a hub.
	assert.ok(!pages.some((l) => l.kind === 'service'));
	const hub = listingPage(LISTING_SHELL, pages.find((l) => l.kind === 'services')!, o);
	assert.match(hub, /href="\/doctors\/%D8%AE%D8%AF%D9%85%D8%A7%D8%AA\/[^"]+\/[^"]+\/">زراعة الأسنان في دمشق<\/a>/);
	for (const l of pages) assert.doesNotMatch(l.title + l.h1 + l.lead + l.description, /\d|أفضل|افضل/);
});

test('a page of questions needs real answers from more than one doctor, each under its author', () => {
	const long = 'يختلف ذلك من حالة إلى أخرى، ويحدده الطبيب بعد المعاينة السريرية والصورة.';
	const one = { ...doctor, faqs: { 'كم جلسة يحتاج علاج العصب؟': long, 'هل التبييض يؤذي الأسنان؟': long, 'قصير؟': 'لا' } };
	assert.ok(!listings([one, second]).some((l) => l.kind === 'questions'), 'one author is not a page');
	const pages = listings([one, { ...second, faqs: { 'متى أستطيع الأكل بعد الحشوة؟': long, 'هل التبييض يؤذي الأسنان؟': 'جواب آخر' } }]);
	const page = pages.find((l) => l.kind === 'questions')!;
	assert.equal(page.path, '/doctors/طب-الاسنان/اسئلة/');
	assert.deepEqual(page.qa!.map((x) => x.doctor.public_token), ['TOKEN123', 'TOKEN123', 'TOKEN456']);
	const html = listingPage(LISTING_SHELL, page, o);
	assert.match(html, /<article><h2>كم جلسة يحتاج علاج العصب؟<\/h2><p>[^<]+<\/p><a href="\/doctor\/TOKEN123">جواب د\. سامي النجار — طب الأسنان<\/a><\/article>/);
	const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1])['@graph'][0];
	assert.equal(ld['@type'], 'FAQPage');
	assert.equal(ld.mainEntity[2].acceptedAnswer.author.url, 'https://docsera.app/doctor/TOKEN456');
	assert.match(page.lead, /رأي الطبيب الذي كتبه/);
	// The specialty's page and the hub lead to it.
	assert.ok(pages.find((l) => l.kind === 'specialty')!.siblings.some((g) => g.links.some((x) => x.path === page.path)));
});

// ----- The name in Latin letters --------------------------------------------------------------
test('the Latin name rule: what is cleaned, what passes, what is refused', () => {
	for (const ok of ['Sami Al-Najjar', "Dr. Sami O'Brien-Haddad Jr.", 'ab', 'a'.repeat(80), 'José Müller', 'Çağla Öztürk', "Zoë D'Arcy-Lefèvre",
		'İnan Şahin', 'Œuvre Ærø', 'é'.repeat(80), 'Àß', 'ÿž']) {
		assert.equal(cleanLatinName(ok), ok);
		assert.ok(isValidLatinName(cleanLatinName(ok)), ok);
	}
	assert.equal(cleanLatinName('  Sami   Najjar '), 'Sami Najjar');
	// An accent typed as a separate mark (e + U+0301) is the one letter «é».
	assert.equal(cleanLatinName('Jose\u0301'), 'José');
	assert.equal(doctorLatinName({ name_latin: 'Jose\u0301 Lefe\u0300vre' }), 'José Lefèvre');
	for (const none of [null, undefined, '', '    ']) {
		assert.equal(cleanLatinName(none), null);
		assert.ok(isValidLatinName(cleanLatinName(none)));
	}
	for (const bad of ['S', 'é', ".-'", '- -', 'سامي', 'Sami النجار', 'Sami3', 'Sami_Najjar', 'Sami/Najjar', '<b>Sami</b>', 'Sami@x',
		'Ｓａｍｉ', 'S\u0430mi', 'Σami', 'Sami’s', 'Sami – N', 'Sami × N', 'Sami ÷ N', 'Samiſ', 'Sami\u0301\u0301\u0327x\u0338', 'Sami ǅ', 'a'.repeat(81),
		'é'.repeat(81)]) {
		assert.ok(!isValidLatinName(cleanLatinName(bad)), bad);
		assert.equal(doctorLatinName({ name_latin: bad }), '', bad);
	}
	assert.equal(doctorLatinName({ name_latin: '  Sami   Najjar ' }), 'Sami Najjar');
	for (const d of [{}, { name_latin: null }, { name_latin: 7 }, { name_latin: ['Sami'] }]) assert.equal(doctorLatinName(d), '');
});

const ldOf = (html: string) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1])['@graph'];
const metaOf = (html: string, key: string) => new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`).exec(html)![1];

test('a doctor with a Latin name: under his name, in the title, the descriptions and the data', () => {
	const html = doctorPage(DOCTOR_SHELL, { ...doctor, name_latin: "  Sami   O'Brien " }, o);
	const shown = 'Sami O&#39;Brien';
	assert.ok(html.includes(`<h2 data-doctor-name style="--fs:31">د. سامي النجار</h2><p dir="ltr" lang="en" data-doctor-latin><span data-doctor-latin-t>${shown}</span></p>`));
	assert.ok(html.includes(`<title>د. سامي النجار (${shown}) — طب الأسنان، دمشق | DocSera</title>`));
	for (const key of ['og:title', 'twitter:title']) assert.equal(metaOf(html, key), `د. سامي النجار (${shown}) — طب الأسنان، دمشق | DocSera`);
	for (const key of ['description', 'og:description', 'twitter:description']) {
		assert.ok(metaOf(html, key).startsWith(`ملف د. سامي النجار (${shown}) على DocSera — طب الأسنان في دمشق: `), key);
		assert.equal(metaOf(html, key).split(shown).length, 2, key + ' names it once');
	}
	const graph = ldOf(html);
	assert.equal(graph[0].alternateName[0], "Sami O'Brien", 'the Latin name comes first');
	assert.equal(graph[0].name, 'د. سامي النجار');
	assert.equal(embedded(html).doctor.name_latin, "Sami O'Brien");
	// The centre's team cards neither draw nor carry it.
	const centre = centerPage(CENTER_SHELL, { id: 'c-1', name: 'مركز' }, [{ ...doctor, name_latin: 'Sami Najjar' }], o);
	assert.ok(!centre.includes('Sami Najjar'));
});

test('no Latin name, an invalid one or no column at all: the page is as without it', () => {
	const without = doctorPage(DOCTOR_SHELL, doctor, o);
	assert.match(without, /<p dir="ltr" lang="en" data-doctor-latin hidden><span data-doctor-latin-t><\/span><\/p>/);
	assert.ok(!without.includes('alternateName":"Sami'));
	assert.ok(!('name_latin' in embedded(without).doctor), 'a server without the column');
	for (const name_latin of [null, '', 'S', 'سامي', 'Sami3', '<b>Sami</b>', 'a'.repeat(81)]) {
		const html = doctorPage(DOCTOR_SHELL, { ...doctor, name_latin }, o);
		assert.equal(embedded(html).doctor.name_latin, null);
		assert.equal(html.replace(',"name_latin":null', ''), without, String(name_latin));
	}
	assert.ok(ldOf(without)[0].alternateName.every((n: string) => !/[A-Za-z]/.test(n)), 'only his Arabic forms');
});

test('his name as patients write it: once in a sentence on the page, and in the data', () => {
	// «د. أحمد سرّي العالول» is searched as «الطبيب أحمد العالول» — no father's name, the whole word.
	const row = { ...doctor, first_name: 'أحمد', middle_name: 'سرّي', last_name: 'العالول', contact_phones: [{ city_code: '011', number: '4412345' }] };
	const html = doctorPage(DOCTOR_SHELL, row, o);
	assert.ok(html.includes('<p data-intro>الدكتور أحمد العالول، طبيب أسنان في دمشق. في هذه الصفحة عيادة الطبيب أحمد العالول: رقمها، عنوانها، ساعات عملها، وحجز موعد.</p>'));
	assert.deepEqual(ldOf(html)[0].alternateName, ['الدكتور أحمد العالول', 'الطبيب أحمد العالول', 'دكتور أحمد العالول', 'أحمد العالول', 'أحمد سرّي العالول', 'أحمد سري العالول']);
	assert.equal(ldOf(html)[0].name, 'د. أحمد سرّي العالول');
	assert.match(html, /<title>د\. أحمد سرّي العالول — طب الأسنان، دمشق \| DocSera<\/title>/, 'the title is unchanged');

	const woman = doctorPage(DOCTOR_SHELL, { ...doctor, first_name: 'ريتا', last_name: 'خياطة', gender: 'أنثى' }, o);
	assert.ok(woman.includes('<p data-intro>الدكتورة ريتا خياطة، طبيبة أسنان في دمشق. في هذه الصفحة عيادة الطبيبة ريتا خياطة: '));
	assert.deepEqual(ldOf(woman)[0].alternateName.slice(0, 2), ['الدكتورة ريتا خياطة', 'الطبيبة ريتا خياطة']);

	// Not a physician title, or no stated gender: never called a doctor, never a gendered word.
	for (const change of [{ title: 'أ.' }, { gender: null }]) {
		const page = doctorPage(DOCTOR_SHELL, { ...doctor, ...change }, o);
		assert.ok(!/الدكتور|الطبيب|دكتور /.test(page.match(/<p data-intro>([^<]*)<\/p>/)![1]), JSON.stringify(change));
		assert.ok(ldOf(page)[0].alternateName.every((n: string) => !/دكتور|طبيب/.test(n)), JSON.stringify(change));
	}
	// A row without a first or a family name: no sentence, nothing invented.
	assert.match(doctorPage(DOCTOR_SHELL, { public_token: 'T1' }, o), /<p data-intro hidden><\/p>/);
	// Escaped like every other word of the row.
	const evil = doctorPage(DOCTOR_SHELL, { ...doctor, last_name: '<script>x</script>' }, o);
	assert.ok(!evil.match(/<p data-intro>[^<]*<script>/));
});

test('a doctor with no name of his own gets no Latin name after «طبيب»', () => {
	const html = doctorPage(DOCTOR_SHELL, { public_token: 'T1', name_latin: 'Sami Najjar' }, o);
	assert.match(html, /<title>طبيب \| DocSera<\/title>/);
	assert.match(html, /data-doctor-latin hidden/);
	assert.equal(ldOf(html)[0].alternateName, undefined);
});
