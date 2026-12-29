// One HTML page per public doctor and centre, for search engines and link previews.
//
// /doctor/<token> and /center/<id> are a single static shell each: the profile arrives by
// script. A crawler therefore read the same empty page for every doctor, under the same
// title. This module takes the built shell and a row of `public_doctors` /
// `public_centers` and returns that profile's own page: its title, description, canonical
// address, link-preview tags, schema.org data, and the profile's words already in the
// HTML. The page's script then draws from the row embedded in the page, at once, and
// refreshes it from the API in the background.
//
// Pure: no network, no file system, no DOM (scripts/entity-pages.ts does the fetching and
// writing). Every reading of a row comes from site/profile-data.ts, the same module the
// browser draws with.
//
// The shells are edited by pattern, so every edit is strict: a pattern that no longer
// matches throws, the generation fails, and the pages already on disk stay as they are.
// `npm test` and the image build both run these edits against the real shells.
import {
	BIO_CLAMP, CENTER_PLACEHOLDER, SERVICES_SHOWN, bioText, centerAddress, centerHours, centerImageUrl, centerName,
	centerHeadText, centerNameFontSize, centerTypeLabel, doctorAddress, doctorFullName, doctorHeadText, doctorLatinName, doctorPhotoUrl, doctorPlace, doctorSpecialty, hasHours,
	isPhysician, languageNames, mapPoint, mapsUrl, nameFontSize, parsed, placeholderFor, serviceTitles, stringList,
	contactNumbers, doctorTags, faqItems, isDental, phoneLabel, priceItems, weekLines, type ContactNumber, type FaqItem, type PriceItem,
} from './site/profile-data.ts';
import { listings, listingsOf, type Listing } from './site/listing-data.ts';
import { parseSocialLinks, socialLogosIn, socialTiles } from './site/social-links.ts';
import { doctorIntro, doctorSpokenNames } from './site/spoken-name.ts';
import { picture } from './site/academy.ts';

export { listings, listingsOf, type Listing };

export const SITE = 'https://docsera.app';
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export type Row = Record<string, any>;
/** `listings`: the listing pages of this run, so a profile can name the ones it is on. */
export interface Options { api: string; listings?: Listing[] }

// ----- What a page carries of a row ---------------------------------------------------------
// Only the columns the page draws. The views already blank every private column; this
// list is a second gate, so a column added to a view later never reaches static HTML by
// accident. The clinic's public numbers are here; the sign-in phone and every e-mail are not.
const DOCTOR_FIELDS = [
	'id', 'public_token', 'title', 'first_name', 'middle_name', 'last_name', 'name_latin', 'gender', 'placeholder_style',
	'specialty', 'specialties', 'specialty_key', 'clinic', 'address', 'location', 'doctor_image',
	'profile_description', 'opening_hours', 'offered_services', 'pricing', 'faqs', 'languages',
	'is_bookable_subscription', 'verification_status', 'require_confirmation', 'messages_enabled', 'is_messageable_subscription',
	// The numbers the clinic published for patients — never `phone_number`, the sign-in number.
	'contact_mobile', 'contact_phones',
	'social_links',
];
const TEAM_FIELDS = [...DOCTOR_FIELDS, 'center_kind', 'center_opening_hours'].filter((k) => !['profile_description', 'offered_services', 'pricing', 'faqs', 'languages', 'location', 'contact_mobile', 'contact_phones', 'social_links', 'name_latin'].includes(k));
const CENTER_FIELDS = [
	'id', 'name', 'type', 'description', 'address', 'location', 'center_image', 'logo_url',
	'opening_hours', 'specialties', 'offered_services', 'languages', 'insurance_accepted', 'facilities',
	'mobile_number', 'phones',
	'social_links',
];
// Of social_links and name_latin only what may be shown is carried.
const carried = (row: Row, k: string) => (k === 'social_links' ? parseSocialLinks(row[k]) : k === 'name_latin' ? doctorLatinName(row) || null : row[k]);
const pick = (row: Row, fields: string[]) => Object.fromEntries(fields.filter((k) => row[k] !== undefined).map((k) => [k, carried(row, k)]));

// ----- Escaping -----------------------------------------------------------------------------
export const esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** JSON for a <script> body: nothing in it can close the element or open a comment. */
const scriptJson = (v: any) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/[\s،.:؛-]+\S*$/, '') + '…');

// ----- Strict edits of the built shell ------------------------------------------------------
export class TemplateError extends Error {}

/** Applies ordered edits to the shell; each must find its place. */
class Page {
	html: string;
	constructor(html: string) { this.html = html; }

	private replace(re: RegExp, what: string, fn: (...m: string[]) => string, all = false) {
		let hits = 0;
		this.html = this.html.replace(all ? new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g') : re, (...m) => { hits++; return fn(...(m as string[])); });
		if (!hits) throw new TemplateError(`shell changed: no place for ${what}`);
		return this;
	}
	/** The opening tag that carries `marker` (a `data-…` attribute, with or without a value). */
	private tag(marker: string) {
		const m = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		return `<([a-z0-9]+)\\b((?:[^>]*\\s)?${m}(?=[\\s>])[^>]*)>`;
	}
	/** The text of every element carrying `marker` (elements that hold text only). */
	text(marker: string, text: string, all = false) {
		return this.replace(new RegExp(`${this.tag(marker)}[^<]*</\\1>`), marker, (_m, tag, attrs) => `<${tag}${attrs}>${esc(text)}</${tag}>`, all);
	}
	/** The children of the (empty) element carrying `marker`. */
	fill(marker: string, html: string) {
		return this.replace(new RegExp(`${this.tag(marker)}\\s*</\\1>`), marker, (_m, tag, attrs) => `<${tag}${attrs}>${html}</${tag}>`);
	}
	show(marker: string) {
		return this.replace(new RegExp(this.tag(marker)), marker, (_m, tag, attrs) => {
			const shown = attrs.replace(/\shidden(?=\s|$)/, '');
			if (shown === attrs) throw new TemplateError(`shell changed: ${marker} is not hidden`);
			return `<${tag}${shown}>`;
		});
	}
	attr(marker: string, name: string, value: string) {
		return this.replace(new RegExp(this.tag(marker)), marker, (_m, tag, attrs) => {
			const without = attrs.replace(new RegExp(`\\s${name}="[^"]*"`), '');
			return `<${tag}${without} ${name}="${esc(value)}">`;
		});
	}
	addClass(marker: string, cls: string) {
		return this.replace(new RegExp(this.tag(marker)), marker, (_m, tag, attrs) => {
			const next = attrs.replace(/\sclass="([^"]*)"/, (_c: string, v: string) => ` class="${v} ${cls}"`);
			return `<${tag}${next === attrs ? `${attrs} class="${cls}"` : next}>`;
		});
	}
	swap(re: RegExp, what: string, to: string) { return this.replace(re, what, () => to); }
	after(re: RegExp, what: string, html: string) { return this.replace(re, what, (m) => m + html); }
	/** Removes a block that holds no element of its own tag inside it. */
	drop(marker: string) {
		return this.replace(new RegExp(`${this.tag(marker)}[\\s\\S]*?</\\1>\\s*`), marker, () => '');
	}
}

// ----- The head ------------------------------------------------------------------------------
interface Head { title: string; description: string; url: string; image: string; large: boolean; ld: any; type?: string }

function writeHead(p: Page, h: Head) {
	// Out: the shell's generic title, description and preview tags. In: this profile's.
	p.html = p.html
		.replace(/<title>[\s\S]*?<\/title>/, '')
		.replace(/<link rel="canonical"[^>]*>/g, '')
		.replace(/<meta (?:name="description"|property="og:[^"]*"|name="twitter:[^"]*") content="[^"]*"\s*\/?>/g, '');
	const tags = [
		`<title>${esc(h.title)}</title>`,
		`<meta name="description" content="${esc(h.description)}">`,
		`<link rel="canonical" href="${esc(h.url)}">`,
		`<meta property="og:type" content="${h.type || 'profile'}">`,
		`<meta property="og:site_name" content="DocSera">`,
		`<meta property="og:locale" content="ar_SY">`,
		`<meta property="og:title" content="${esc(h.title)}">`,
		`<meta property="og:description" content="${esc(h.description)}">`,
		`<meta property="og:url" content="${esc(h.url)}">`,
		`<meta property="og:image" content="${esc(h.image)}">`,
		...(h.large ? [`<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`] : []),
		`<meta name="twitter:card" content="${h.large ? 'summary_large_image' : 'summary'}">`,
		`<meta name="twitter:title" content="${esc(h.title)}">`,
		`<meta name="twitter:description" content="${esc(h.description)}">`,
		`<meta name="twitter:image" content="${esc(h.image)}">`,
		`<script type="application/ld+json">${scriptJson(h.ld)}</script>`,
	].join('');
	p.after(/<meta name="viewport"[^>]*>/, 'the head', tags);
}

// ----- schema.org ---------------------------------------------------------------------------
const DAY_NAMES: Record<string, string> = { sat: 'Saturday', sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday' };
const hhmm = (t: any) => {
	const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ''));
	if (!m) return '';
	const h = Number(m[1]);
	return h >= 24 ? '23:59' : `${String(h).padStart(2, '0')}:${m[2]}`;
};
function hoursLd(raw: any) {
	const hours = parsed(raw);
	if (!hasHours(hours)) return undefined;
	const out: any[] = [];
	Object.entries(DAY_NAMES).forEach(([key, day]) => {
		(Array.isArray(hours[key]) ? hours[key] : []).forEach((x: any) => {
			const opens = hhmm(x?.from), closes = hhmm(x?.to);
			if (opens && closes) out.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${day}`, opens, closes });
		});
	});
	return out.length ? out : undefined;
}
function addressLd(raw: any, street: string) {
	const a = parsed(raw);
	const city = String(a?.city ?? '').trim();
	if (!street && !city) return undefined;
	return { '@type': 'PostalAddress', streetAddress: street || undefined, addressLocality: city || undefined, addressCountry: 'SY' };
}
const geoLd = (location: any) => {
	const p = mapPoint(location);
	return p ? { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lng } : undefined;
};
export const listingUrl = (path: string) => SITE + encodeURI(path);
/** DocSera › [the listing pages above] › this page. */
const breadcrumb = (name: string, url: string, above: { name: string; path: string }[] = []) => ({
	'@type': 'BreadcrumbList',
	itemListElement: [
		{ '@type': 'ListItem', position: 1, name: 'DocSera', item: SITE + '/' },
		...above.map((c, i) => ({ '@type': 'ListItem', position: i + 2, name: c.name, item: listingUrl(c.path) })),
		{ '@type': 'ListItem', position: above.length + 2, name, item: url },
	],
});
const publisher = { '@type': 'Organization', '@id': SITE + '/#organization', name: 'DocSera', alternateName: 'دوكسيرا', url: SITE + '/' };
/** Drops undefined / empty members so the JSON carries only what the profile has. */
const tidy = (o: any): any => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)));

// ----- A doctor ------------------------------------------------------------------------------
export const doctorUrl = (token: string) => `${SITE}/doctor/${token}`;
export const centerUrl = (id: string) => `${SITE}/center/${id}`;

export function doctorHead(d: Row, o: Options): Head {
	const full = doctorFullName(d), shown = full || 'طبيب';
	const spec = doctorSpecialty(d), place = doctorPlace(d), services = serviceTitles(d.offered_services);
	const bookable = d.is_bookable_subscription === true;
	const url = doctorUrl(d.public_token), photo = doctorPhotoUrl(o.api, d);
	const { title, description } = doctorHeadText(d);
	const bio = oneLine(bioText(d.profile_description));
	const prices = priceItems(d.pricing), faqs = faqItems(d.faqs);
	return {
		title,
		description,
		url,
		image: photo || SITE + '/og-image.png',
		large: !photo,
		ld: {
			'@context': 'https://schema.org',
			'@graph': [
				tidy({
					'@type': isDental(d) ? 'Dentist' : isPhysician(d) ? 'Physician' : 'MedicalBusiness',
					'@id': url + '#provider',
					name: shown,
					// His Latin name, and his name as patients write it («الطبيب أحمد العالول»).
					alternateName: full ? [doctorLatinName(d), ...doctorSpokenNames(d)].filter(Boolean) : undefined,
					url,
					image: photo || undefined,
					description: bio ? cut(bio, 300) : description,
					medicalSpecialty: spec || undefined,
					address: addressLd(d.address, doctorAddress({ ...parsed(d.address), city: '' })),
					geo: geoLd(d.location),
					hasMap: mapPoint(d.location) ? mapsUrl(mapPoint(d.location)!) : undefined,
					telephone: contactNumbers(d, 'doctor')[0]?.tel,
					openingHoursSpecification: hoursLd(d.opening_hours),
					knowsLanguage: stringList(d.languages),
					knowsAbout: services,
					// A price is stated only as a plain number in a currency the clinic named.
					makesOffer: prices.filter((i) => i.value !== undefined && /^[A-Z]{3}$/.test(i.currency)).map((i) => ({ '@type': 'Offer', name: i.service, price: i.value, priceCurrency: i.currency })),
					isAcceptingNewPatients: bookable ? true : undefined,
					potentialAction: bookable ? { '@type': 'ReserveAction', name: 'احجز موعداً', target: url } : undefined,
				}),
				tidy({
					'@type': 'ProfilePage', '@id': url, url, name: shown, inLanguage: 'ar', mainEntity: { '@id': url + '#provider' }, isPartOf: { '@type': 'WebSite', '@id': SITE + '/#website', url: SITE + '/', name: 'DocSera' }, publisher,
					// His own answers to the questions his patients ask.
					hasPart: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a, author: { '@id': url + '#provider' } } })),
				}),
				// The way up: his specialty, city and neighbourhood pages (only in the data — his page stays his).
				breadcrumb(shown, url, listingsOf(d, o.listings || []).pop()?.crumbs || []),
			],
		},
	};
}

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.600 4.600L19 7.600"/></svg>';
const lis = (items: string[], icon = '') => items.map((t) => `<li>${icon}${esc(t)}</li>`).join('');

/** The sections both pages print the same way. */
function writeShared(p: Page, row: Row, bioValue: any, hours: any, o: { langs: boolean }) {
	const bio = bioText(bioValue);
	if (bio) {
		p.show('data-sec="bio"').text('data-bio', bio);
		if (bio.length >= BIO_CLAMP) p.addClass('data-bio', 'short').show('data-bio-more');
	}
	const services = serviceTitles(row.offered_services);
	if (services.length) {
		p.show('data-sec="services"').fill('data-services', lis(services, TICK));
		if (services.length > SERVICES_SHOWN) p.addClass('data-services', 'short').show('data-svc-more');
	}
	if (hasHours(hours)) {
		// Today's line and the open / closed pill depend on the hour: the script writes them.
		p.show('data-sec="hours"').fill('data-week', weekLines(hours).map(([, label, text]) => `<div><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>`).join(''));
	}
	const langs = languageNames(row.languages);
	if (o.langs && langs.length) p.show('data-sec="langs"').fill('data-langs', langs.map((l) => `<span>${esc(l)}</span>`).join(''));
	const point = mapPoint(row.location);
	if (point) p.attr('data-map-link', 'href', mapsUrl(point)).show('data-map-link');
}

/** «رقم العيادة»: the call button on the first number, every number as its own link. */
function writeContact(p: Page, numbers: ContactNumber[]) {
	if (!numbers.length) return;
	p.show('data-sec="call"').attr('data-call', 'href', 'tel:' + numbers[0].tel);
	p.fill('data-phones', numbers.map((n) => `<li><a href="tel:${esc(n.tel)}" dir="ltr">${esc(n.text)}</a><span>${esc(phoneLabel(n.kind))}</span></li>`).join(''));
}

/** The social accounts, with the logo addresses the built shell names. */
function writeSocial(p: Page, row: Row) {
	const links = parseSocialLinks(row.social_links);
	if (!links.length) return;
	const logos = socialLogosIn(p.html);
	if (links.some((l) => !logos[l.network])) throw new TemplateError('shell changed: a social network has no logo');
	p.show('data-sec="social"').fill('data-social-list', socialTiles(links, logos));
}

/** «أسعار الخدمات» and «أسئلة شائعة»: what the clinic stated, word for word. */
function writePrices(p: Page, items: PriceItem[]) {
	if (items.length) p.show('data-sec="prices"').fill('data-prices', items.map((i) => `<div><dt>${esc(i.service)}</dt><dd>${esc(i.text)}</dd></div>`).join(''));
}
function writeFaqs(p: Page, items: FaqItem[]) {
	if (items.length) p.show('data-sec="faqs"').fill('data-faqs', items.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join(''));
}

function embed(p: Page, data: any) {
	p.swap(/<\/body>/, 'the body end', `<script type="application/json" id="entity-data">${scriptJson(data)}</script></body>`);
}

export function doctorPage(shell: string, d: Row, o: Options): string {
	if (!ID_RE.test(String(d.public_token || ''))) throw new Error('doctor row without a usable token');
	const p = new Page(shell);
	const head = doctorHead(d, o);
	writeHead(p, head);

	const full = doctorFullName(d), shown = full || 'طبيب';
	const spec = doctorSpecialty(d), place = doctorPlace(d), bookable = d.is_bookable_subscription === true;

	// The page opens on the profile, not on «جارٍ التحميل»; the two «not found» messages
	// are not part of a page that exists.
	p.drop('data-state="loading"').drop('data-state="not-found"').drop('data-state="invalid"').show('data-state="doctor"');
	p.swap(/class="cd is-loading"/, 'the card', 'class="cd is-ready"');

	p.text('data-hx-lead', bookable ? 'احجز موعدك مع' : 'تعرّف على').text('data-hx-name', shown);
	p.text('data-hx-sub', [spec, [place.clinic, place.city].filter(Boolean).join('، ')].filter(Boolean).join(' · '));
	p.text('data-book-label', bookable ? 'احجز موعداً' : 'افتح في التطبيق', true);
	p.text('data-end-title', bookable ? `احجز موعدك مع ${shown}` : `تابع ${shown} على DocSera`);

	p.text('data-doctor-name', shown).attr('data-doctor-name', 'style', `--fs:${nameFontSize(shown)}`);
	p.text('data-doctor-specialty', spec || 'طبيب').text('data-cd-back-name', shown);
	const latin = full ? doctorLatinName(d) : '';
	if (latin) p.text('data-doctor-latin-t', latin).show('data-doctor-latin');
	if (place.where) p.text('data-doctor-card-place-t', place.where).show('data-doctor-card-place');
	if (d.verification_status === 'verified') p.show('data-doctor-tick');
	p.attr('data-doctor-image', 'alt', full).attr('data-doctor-image', 'src', doctorPhotoUrl(o.api, d) || placeholderFor(d));

	if (place.title) {
		p.show('data-sec="place"').text('data-doctor-clinic', place.title).text('data-doctor-address-text', place.sub);
	}
	writeContact(p, contactNumbers(d, 'doctor'));
	writeSocial(p, d);
	writeShared(p, d, d.profile_description, d.opening_hours, { langs: true });
	writePrices(p, priceItems(d.pricing));
	writeFaqs(p, faqItems(d.faqs));
	const intro = doctorIntro(d);
	if (intro) p.text('data-intro', intro).show('data-intro');
	embed(p, { doctor: pick(d, DOCTOR_FIELDS) });
	return p.html;
}

// ----- A centre ------------------------------------------------------------------------------
function centerLdType(c: Row, team: Row[]): string {
	const t = String(c.type || '').trim();
	if (t === 'hospital') return 'Hospital';
	if (t === 'lab' || t === 'laboratory') return 'DiagnosticLab';
	if (t === 'pharmacy') return 'Pharmacy';
	if (t.startsWith('dental') || (team.length > 0 && team.every(isDental))) return 'Dentist';
	return 'MedicalClinic';
}

export function centerHead(c: Row, team: Row[], o: Options): Head {
	const name = centerName(c), label = centerTypeLabel(c), addr = centerAddress(c.address);
	const city = String(parsed(c.address)?.city ?? '').trim();
	const url = centerUrl(c.id), image = centerImageUrl(o.api, c);
	const services = serviceTitles(c.offered_services), hours = centerHours(c, team);
	const bookable = team.some((d) => d.is_bookable_subscription === true);
	const { title, description } = centerHeadText(c, team);
	const bio = oneLine(bioText(c.description));
	const details = String(parsed(c.address)?.details ?? '').trim();
	return {
		title,
		description,
		url,
		image: image || SITE + '/og-image.png',
		large: !image,
		ld: {
			'@context': 'https://schema.org',
			'@graph': [
				tidy({
					'@type': centerLdType(c, team),
					'@id': url + '#provider',
					name,
					url,
					image: image || undefined,
					description: bio ? cut(bio, 300) : description,
					medicalSpecialty: stringList(c.specialties),
					address: addressLd(c.address, [centerAddress({ ...parsed(c.address), city: '' }), details && details.toLowerCase() !== 'null' ? details : ''].filter(Boolean).join('، ')),
					geo: geoLd(c.location),
					hasMap: mapPoint(c.location) ? mapsUrl(mapPoint(c.location)!) : undefined,
					telephone: contactNumbers(c, 'center')[0]?.tel,
					openingHoursSpecification: hoursLd(hours),
					knowsLanguage: stringList(c.languages),
					knowsAbout: services,
					employee: team.filter((d) => ID_RE.test(String(d.public_token || ''))).map((d) => tidy({
						'@type': 'Person', name: doctorFullName(d), jobTitle: doctorSpecialty(d) || undefined, url: doctorUrl(d.public_token),
					})),
					potentialAction: bookable ? { '@type': 'ReserveAction', name: 'احجز موعداً', target: url } : undefined,
				}),
				breadcrumb(name, url),
			],
		},
	};
}

/** One member's tile, a link to the doctor's own page when it has one. Same markup the script draws. */
export function teamTile(d: Row, o: Options): string {
	const name = doctorFullName(d), spec = doctorSpecialty(d);
	const inner = `<img src="${esc(doctorPhotoUrl(o.api, d) || placeholderFor(d))}" alt="" width="66" height="66" loading="lazy" decoding="async"><b>${esc(name)}</b>` +
		(spec ? `<span>${esc(spec)}</span>` : '') +
		(d.is_bookable_subscription !== true ? '<small>غير متاح حالياً</small>' : '');
	return ID_RE.test(String(d.public_token || '')) ? `<a class="tc" href="/doctor/${d.public_token}">${inner}</a>` : `<div class="tc">${inner}</div>`;
}

export function centerPage(shell: string, c: Row, team: Row[], o: Options): string {
	if (!ID_RE.test(String(c.id || ''))) throw new Error('centre row without a usable id');
	const p = new Page(shell);
	writeHead(p, centerHead(c, team, o));

	const name = centerName(c), label = centerTypeLabel(c), addr = centerAddress(c.address);
	const address = parsed(c.address), city = String(address?.city ?? '').trim();
	const bookable = team.some((d) => d.is_bookable_subscription === true);

	p.drop('data-state="loading"').drop('data-state="not-found"').drop('data-state="invalid"').show('data-state="center"');
	p.swap(/class="cd is-loading"/, 'the card', 'class="cd"');

	p.text('data-hx-lead', bookable ? 'احجز موعدك في' : 'تعرّف على').text('data-hx-name', name);
	p.text('data-hx-sub', [label, city].filter(Boolean).join(' · '));
	p.text('data-book-label', bookable ? 'احجز موعداً' : 'افتح في التطبيق', true);
	p.text('data-end-title', bookable ? `احجز موعدك في ${name}` : `تابع ${name} على DocSera`);

	p.text('data-center-name', name).attr('data-center-name', 'style', `--fs:${centerNameFontSize(name)}`);
	p.text('data-center-type', label).text('data-cd-back-name', name);
	if (addr) p.text('data-center-card-place-t', addr).show('data-center-card-place');
	p.attr('data-center-image', 'alt', name).attr('data-center-image', 'src', centerImageUrl(o.api, c) || CENTER_PLACEHOLDER);

	const lists: [string, string[]][] = [['specialties', stringList(c.specialties)], ['insurance', stringList(c.insurance_accepted)], ['facilities', stringList(c.facilities)]];
	lists.forEach(([key, items]) => { if (items.length) p.show(`data-sec="${key}"`).fill(`data-list-${key}`, lis(items)); });

	if (addr) {
		p.show('data-sec="place"').text('data-place-name', name).text('data-place-addr', addr);
		const details = String(address?.details ?? '').trim();
		if (details && details.toLowerCase() !== 'null') p.text('data-place-details', details).show('data-place-details');
	}
	if (team.length) {
		p.show('data-sec="team"').fill('data-team', team.map((d) => teamTile(d, o)).join(''));
		if (team.length === 1) p.addClass('data-team', 'solo');
	}
	writeContact(p, contactNumbers(c, 'center'));
	writeSocial(p, c);
	writeShared(p, c, c.description, centerHours(c, team), { langs: true });
	embed(p, { center: pick(c, CENTER_FIELDS), team: team.map((d) => pick(d, TEAM_FIELDS)) });
	return p.html;
}

// ----- The team of each centre --------------------------------------------------------------
/** centre id → its doctors, in the order of `public_center_doctors`, each with its place data. */
export function teamsByCenter(links: Row[], doctors: Row[]): Map<string, Row[]> {
	const byId = new Map(doctors.map((d) => [String(d.id), d]));
	const out = new Map<string, Row[]>();
	links.forEach((l) => {
		const d = byId.get(String(l.doctor_id));
		if (!d) return;
		const team = out.get(String(l.center_id)) || [];
		if (team.some((x) => x.id === d.id) || team.length >= 40) return;
		team.push({ ...d, center_kind: l.kind, center_opening_hours: l.opening_hours });
		out.set(String(l.center_id), team);
	});
	return out;
}

// ----- A listing page ------------------------------------------------------------------------
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.500 6-6 6 6 6"/></svg>';

function listingCard(d: Row, o: Options, notes: string[] = []): string {
	const name = doctorFullName(d) || 'طبيب', spec = doctorSpecialty(d), place = doctorPlace(d);
	const where = [place.clinic, place.address].filter(Boolean).join(' · ');
	const tag = doctorTags(d)[0]?.[1];
	return `<a class="lc" href="/doctor/${esc(d.public_token)}" data-id="${esc(d.id || '')}">` +
		`<img src="${esc(doctorPhotoUrl(o.api, d) || placeholderFor(d))}" alt="" width="64" height="64" loading="lazy" decoding="async">` +
		`<span class="lc-t"><b>${esc(name)}</b>${spec ? `<span>${esc(spec)}</span>` : ''}${where ? `<small>${esc(where)}</small>` : ''}${notes.map((n) => `<i>${esc(n)}</i>`).join('')}${tag ? `<em>${esc(tag)}</em>` : ''}</span>${CHEVRON}</a>`;
}

/** One listing page: its words, a card per doctor, and the pages around it. Never a count. */
export function listingPage(shell: string, l: Listing, o: Options): string {
	const p = new Page(shell);
	const url = listingUrl(l.path);
	const doctors = l.doctors.filter((d) => ID_RE.test(String(d.public_token || '')));
	const qa = (l.qa || []).filter((x) => ID_RE.test(String(x.doctor?.public_token || '')));
	const link = (c: { name: string; path: string }) => `<a href="${esc(encodeURI(c.path))}">${esc(c.name)}</a>`;
	writeHead(p, {
		title: l.title, description: l.description, url, image: SITE + '/og-image.png', large: true, type: 'website',
		ld: {
			'@context': 'https://schema.org',
			'@graph': [
				tidy(qa.length ? {
					// Questions and the answers doctors wrote: each answer under its author's name.
					'@type': 'FAQPage', '@id': url, url, name: l.h1, description: l.description, inLanguage: 'ar',
					isPartOf: { '@type': 'WebSite', '@id': SITE + '/#website', url: SITE + '/', name: 'DocSera' }, publisher,
					mainEntity: qa.map((x) => ({
						'@type': 'Question', name: x.q,
						acceptedAnswer: { '@type': 'Answer', text: x.a, author: { '@type': 'Person', name: doctorFullName(x.doctor) || 'طبيب', url: doctorUrl(x.doctor.public_token) } },
					})),
				} : {
					'@type': 'CollectionPage', '@id': url, url, name: l.h1, description: l.description, inLanguage: 'ar',
					isPartOf: { '@type': 'WebSite', '@id': SITE + '/#website', url: SITE + '/', name: 'DocSera' }, publisher,
					mainEntity: doctors.length ? {
						'@type': 'ItemList',
						itemListElement: doctors.map((d, i) => ({ '@type': 'ListItem', position: i + 1, url: doctorUrl(d.public_token), name: doctorFullName(d) || 'طبيب' })),
					} : undefined,
				}),
				breadcrumb(l.crumbs[l.crumbs.length - 1].name, url, l.crumbs.slice(0, -1)),
			],
		},
	});
	p.attr('data-listing', 'data-kind', l.kind);
	const last = l.crumbs.length - 1;
	p.fill('data-crumbs', l.crumbs.map((c, i) => (i === last ? `<b aria-current="page">${esc(c.name)}</b>` : link(c))).join('<i aria-hidden="true">‹</i>'));
	p.text('data-h1', l.h1).text('data-lead', l.lead);
	if (qa.length) {
		p.show('data-qa').fill('data-qa', qa.map((x) => `<article><h2>${esc(x.q)}</h2><p>${esc(x.a)}</p>` +
			`<a href="/doctor/${esc(x.doctor.public_token)}">${esc(['جواب ' + (doctorFullName(x.doctor) || 'الطبيب'), doctorSpecialty(x.doctor)].filter(Boolean).join(' — '))}</a></article>`).join(''));
	}
	if (doctors.length) p.show('data-list').fill('data-list', doctors.map((d) => listingCard(d, o, l.notes?.[d.public_token] || [])).join(''));
	if (l.siblings.length) {
		p.show('data-siblings').fill('data-siblings', l.siblings.map((g) => `<section><h2>${esc(g.heading)}</h2><ul>${g.links.map((x) => `<li>${link(x)}</li>`).join('')}</ul></section>`).join(''));
	}
	return p.html;
}

// ----- The sitemap of profiles --------------------------------------------------------------
const day = (v: any) => {
	const t = Date.parse(String(v ?? ''));
	return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : '';
};
/** One guide video that may be sent to a doctor (/v/<code>-<token>): the shell with its title and picture, for the link's card. */
export const VIDEO_CODE_RE = /^[A-Za-z0-9]{6}$/;
export function videoPage(shell: string, v: Row, o: Options): string {
	if (!VIDEO_CODE_RE.test(String(v.code || ''))) throw new Error('video row without a usable code');
	const p = new Page(shell), title = `${oneLine(String(v.title || 'فيديو'))} | DocSera Pro`;
	writeHead(p, {
		title, description: cut(oneLine(String(v.blurb || 'جواب سؤالك بالفيديو، من دليل DocSera Pro.')), 200), url: `${SITE}/v/${v.code}`,
		image: picture(o.api, v.thumb) || SITE + '/og-image.png', large: false, type: 'video.other', ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: title },
	});
	return p.html;
}

export function profilesSitemap(doctors: Row[], centers: Row[], pages: Listing[] = []): string {
	const url = (loc: string, mod: string) => `  <url><loc>${esc(loc)}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}</url>`;
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...doctors.map((d) => url(doctorUrl(d.public_token), day(d.last_updated))),
		...centers.map((c) => url(centerUrl(c.id), day(c.updated_at))),
		...pages.map((l) => url(listingUrl(l.path), '')),
		'</urlset>',
		'',
	].join('\n');
}
