// Which listing pages exist — «دكتور أسنان في القصور، دمشق» — and what each one says.
// A page exists only for a specialty and a place that a public doctor really has; nothing
// here ever counts doctors in words, or ranks them.
import { faqItems, hasHours, parsed, ranges } from './profile-data.ts';
import { servicesOf, type Offered } from './service-catalog.ts';

type Row = Record<string, any>;

export type ListingKind = 'hub' | 'specialty' | 'city' | 'area' | 'women' | 'friday' | 'services' | 'service' | 'service-city' | 'questions';
/** A question and the answer one doctor wrote for it in his profile. */
export interface Answered { q: string; a: string; doctor: Row }
export interface Link { name: string; path: string }
export interface Listing {
	path: string;
	kind: ListingKind;
	title: string;
	h1: string;
	description: string;
	lead: string;
	crumbs: Link[];
	doctors: Row[];
	/** Neighbouring pages, each group under its own small heading. */
	siblings: { heading: string; links: Link[] }[];
	/** Lines under a doctor's card, by his token: his own wording of the service, his stated price. */
	notes?: Record<string, string[]>;
	/** A page of questions: each with its answer and the doctor who wrote it. */
	qa?: Answered[];
}

const text = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();

/**
 * One address segment for a specialty, a city or a neighbourhood: the Arabic words
 * themselves, with the spellings that differ only by habit folded together, so «القصور»,
 * « حي القصور » and «القصُور» are one page. Empty when nothing usable is left.
 */
export function segment(s: unknown): string {
	const t = text(s)
		.normalize('NFKC')
		.replace(/[\u064B-\u065F\u0670\u0640]/g, '') // harakat, tatweel
		.replace(/[أإآٱ]/g, 'ا')
		.replace(/ى/g, 'ي')
		.replace(/^حي\s+/, '')
		.replace(/[^\u0621-\u064A0-9A-Za-z]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return t.toLowerCase();
}

/** The name a place is shown by: as typed, without the «حي» some put in front. */
const placeName = (s: unknown) => text(s).replace(/^حي\s+/, '');

// What people type for each specialty («دكتور اسنان», not «طب الأسنان»), by the app's keys.
const NOUNS: Record<string, string> = {
	dentistry: 'دكتور أسنان', orthodontics: 'دكتور تقويم أسنان', oral_surgery: 'دكتور جراحة فم وفكين',
	dermatology: 'دكتور جلدية', gynecology: 'دكتور نسائية', reproductive_medicine: 'دكتور عقم وإخصاب',
	pediatrics: 'دكتور أطفال', pediatric_surgery: 'دكتور جراحة أطفال', orthopedics: 'دكتور عظمية',
	cardiology: 'دكتور قلبية', cardiac_surgery: 'دكتور جراحة قلب', vascular_surgery: 'دكتور جراحة أوعية',
	thoracic_surgery: 'دكتور جراحة صدر', ophthalmology: 'دكتور عيون', optometry: 'أخصائي بصريات',
	psychiatry: 'دكتور نفسي', psychology: 'معالج نفسي', ent: 'دكتور أنف أذن حنجرة',
	gastroenterology: 'دكتور هضمية', urology: 'دكتور بولية', nephrology: 'دكتور كلية',
	endocrinology: 'دكتور غدد', neurology: 'دكتور عصبية', neurosurgery: 'دكتور جراحة عصبية',
	internal: 'دكتور داخلية', general: 'طبيب عام', family_medicine: 'طبيب أسرة', emergency: 'طبيب إسعاف',
	general_surgery: 'دكتور جراحة عامة', plastic_surgery: 'دكتور جراحة تجميلية', aesthetics: 'دكتور تجميل',
	pulmonology: 'دكتور صدرية', rheumatology: 'دكتور مفاصل', oncology: 'دكتور أورام', hematology: 'دكتور أمراض دم',
	allergy_immunology: 'دكتور حساسية ومناعة', infectious_disease: 'دكتور أمراض إنتانية', geriatrics: 'دكتور شيخوخة',
	nutrition: 'أخصائي تغذية', physiotherapy: 'معالج فيزيائي', speech_therapy: 'معالج نطق',
	occupational_therapy: 'معالج وظيفي', sports_medicine: 'دكتور طب رياضي', radiology: 'دكتور أشعة',
	anesthesiology: 'دكتور تخدير', pathology: 'دكتور تشريح مرضي',
};

/** «دكتور أسنان» for dentistry; the specialty's own name when the key is not one we know. */
export function searchNoun(specialtyKey: unknown, specialty: unknown): string {
	return NOUNS[text(specialtyKey).toLowerCase()] || text(specialty);
}

/** «دكتور …» → «دكتورة …», for the page of women doctors. */
export const feminine = (noun: string) => noun
	.replace(/^دكتور(?=\s)/, 'دكتورة').replace(/^طبيب(?=\s)/, 'طبيبة').replace(/^معالج(?=\s)/, 'معالجة').replace(/^أخصائي(?=\s)/, 'أخصائية');

const isWoman = (d: Row) => /^(أنثى|انثى|female|f)$/i.test(text(d.gender));
const opensFriday = (d: Row) => hasHours(d.opening_hours) && !!ranges(parsed(d.opening_hours)?.fri);

const HUB: Link = { name: 'الأطباء', path: '/doctors/' };
const WOMEN = 'دكتورة', FRIDAY = 'الجمعة';
// Two words that are never a specialty or a city: the services' own pages, and a specialty's questions.
const SERVICES = 'خدمات', QUESTIONS = 'اسئلة';
const SERVICES_HUB: Link = { name: 'الخدمات', path: `/doctors/${SERVICES}/` };
const OFFERS = 'لكل طبيب عنوان عيادته، رقمها، أوقات الدوام، وحجز موعد مباشرة';

/** The most common spelling in a group, the first one on a tie. */
function common(names: string[]): string {
	const seen = new Map<string, number>();
	names.forEach((n) => seen.set(n, (seen.get(n) || 0) + 1));
	let best = '', top = 0;
	seen.forEach((n, name) => { if (n > top) { best = name; top = n; } });
	return best;
}

function grouped<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
	const out = new Map<string, T[]>();
	rows.forEach((r) => { const k = key(r); if (k) out.set(k, [...(out.get(k) || []), r]); });
	return out;
}

// A page of questions is worth a search engine's time only with real answers from more
// than one doctor: a short «نعم» is an answer on his own page, not a page of its own.
// A service's page is a list to choose from: it needs at least two clinics. One clinic's
// service is on that clinic's own page; a page per service leading to the same single
// profile would be a doorway, not a list.
const MIN_CLINICS = 2;
const MIN_QUESTION = 8, MIN_ANSWER = 40, MIN_ANSWERS = 3, MIN_AUTHORS = 2;
function answered(doctors: Row[]): Answered[] {
	const seen = new Set<string>(), out: Answered[] = [];
	for (const d of doctors) {
		if (!d.public_token) continue;
		for (const f of faqItems(d.faqs)) {
			const key = segment(f.q);
			if (f.q.length < MIN_QUESTION || f.a.length < MIN_ANSWER || !key || seen.has(key)) continue;
			seen.add(key);
			out.push({ q: f.q, a: f.a, doctor: d });
		}
	}
	return out.length >= MIN_ANSWERS && new Set(out.map((x) => x.doctor.public_token)).size >= MIN_AUTHORS ? out.slice(0, 40) : [];
}

/**
 * Every listing page the public doctors support, in a stable order. A doctor without a
 * specialty is on none; without a city, only on his specialty's page; without a
 * neighbourhood, on the city's page.
 */
export function listings(doctors: Row[]): Listing[] {
	const pages: Listing[] = [];
	const rows = doctors.map((d) => {
		const address = parsed(d.address) || {};
		const citySeg = segment(address.city) === QUESTIONS ? '' : segment(address.city);
		return { d, spec: text(d.specialty), specSeg: segment(d.specialty), city: placeName(address.city), citySeg, area: placeName(address.neighborhood), areaSeg: segment(address.neighborhood) };
	}).filter((r) => r.specSeg && r.specSeg !== SERVICES);

	const bySpec = grouped(rows, (r) => r.specSeg);
	const specs = [...bySpec.keys()].sort();
	const cityLinksOfHub: { heading: string; links: Link[] }[] = [];
	const nounOf = (s: string) => {
		const rs = bySpec.get(s)!;
		return searchNoun(common(rs.map((r) => text(r.d.specialty_key))), common(rs.map((r) => r.spec)));
	};

	// ----- «زراعة الأسنان في دمشق»: a service a clinic wrote in its own profile, and a city -----
	const offers = rows.filter((r) => r.citySeg).flatMap((r) => servicesOf(r.d).map((s) => ({ r, s, svcSeg: segment(s.kind.name) })));
	const bySvc = grouped(offers, (x) => x.svcSeg);
	const svcSegs = [...bySvc.keys()].sort();
	/** city → the service pages in it, each with the doctors on it. */
	const svcInCity = new Map<string, { link: Link; tokens: Set<string> }[]>();
	const cityNames = new Map<string, string>();
	const countryLinks: Link[] = [];
	for (const svcSeg of svcSegs) {
		const all = bySvc.get(svcSeg)!, name = all[0].s.kind.name;
		for (const [citySeg, inCity] of grouped(all, (x) => x.r.citySeg)) {
			const city = common(inCity.map((x) => x.r.city));
			if (inCity.length < MIN_CLINICS) continue;
			cityNames.set(citySeg, cityNames.get(citySeg) || city);
			svcInCity.set(citySeg, [...(svcInCity.get(citySeg) || []), { link: { name: `${name} في ${city}`, path: `${SERVICES_HUB.path}${svcSeg}/${citySeg}/` }, tokens: new Set(inCity.map((x) => x.r.d.public_token)) }]);
		}
	}
	const notesOf = (xs: { r: { d: Row }; s: Offered }[]) => Object.fromEntries(xs.map((x) => [x.r.d.public_token, [
		...(x.s.words.length ? [`من خدمات العيادة: ${x.s.words.join('، ')}`] : []),
		...x.s.prices.map((p) => `${p.service}: ${p.text}`),
	]]));
	for (const svcSeg of svcSegs) {
		const all = bySvc.get(svcSeg)!, name = all[0].s.kind.name, svcPath = `${SERVICES_HUB.path}${svcSeg}/`;
		const byCity = grouped(all, (x) => x.r.citySeg);
		const cities = [...byCity.keys()].filter((c) => byCity.get(c)!.length >= MIN_CLINICS).sort();
		// The whole country gets its own page only when it lists more than any one city's page does.
		const wide = all.length >= MIN_CLINICS && !cities.some((c) => byCity.get(c)!.length === all.length);
		for (const citySeg of cities) {
			const inCity = byCity.get(citySeg)!, city = cityNames.get(citySeg)!, path = `${svcPath}${citySeg}/`, h1 = `${name} في ${city}`;
			const priced = inCity.some((x) => x.s.prices.length > 0);
			const has = `العنوان، رقم العيادة، أوقات الدوام${priced ? '، السعر الذي أعلنته العيادة' : ''}، وحجز موعد مباشرة`;
			const specsHere = [...new Set(inCity.map((x) => x.r.specSeg))].sort();
			pages.push({
				path, kind: 'service-city',
				title: `${h1} — العيادات، العناوين${priced ? '، الأسعار' : ''} والحجز | DocSera`,
				h1,
				lead: `عيادات في ${city} سجّلت ${name} بين خدماتها على DocSera: ${has}.`,
				description: `${h1}: عيادات سجّلت هذه الخدمة في ملفها على DocSera — ${has}.`,
				crumbs: [HUB, SERVICES_HUB, ...(wide ? [{ name, path: svcPath }] : []), { name: wide ? city : h1, path }],
				doctors: inCity.map((x) => x.r.d), notes: notesOf(inCity),
				siblings: [
					{ heading: `خدمات أخرى في ${city}`, links: (svcInCity.get(citySeg) || []).map((x) => x.link).filter((l) => l.path !== path) },
					{ heading: `أطباء ${city}`, links: specsHere.map((sp) => ({ name: `${nounOf(sp)} في ${city}`, path: `/doctors/${sp}/${citySeg}/` })) },
				].filter((g) => g.links.length),
			});
		}
		if (wide) {
			pages.push({
				path: svcPath, kind: 'service',
				title: `${name} في سوريا — العيادات، العناوين والحجز | DocSera`,
				h1: `${name} في سوريا`,
				lead: `عيادات سجّلت ${name} بين خدماتها على DocSera: العنوان، رقم العيادة، أوقات الدوام، وحجز موعد مباشرة.`,
				description: `${name} في سوريا: عيادات سجّلت هذه الخدمة في ملفها على DocSera — العنوان، رقم العيادة، أوقات الدوام وحجز موعد.`,
				crumbs: [HUB, SERVICES_HUB, { name, path: svcPath }], doctors: all.map((x) => x.r.d), notes: notesOf(all),
				siblings: [{ heading: 'حسب المدينة', links: cities.map((c) => ({ name: `${name} في ${cityNames.get(c)}`, path: `${svcPath}${c}/` })) }].filter((g) => g.links.length),
			});
			countryLinks.push({ name: `${name} في سوريا`, path: svcPath });
		}
	}
	if (svcInCity.size || countryLinks.length) {
		pages.push({
			path: SERVICES_HUB.path, kind: 'services',
			title: 'خدمات وعلاجات طبية في سوريا — حسب الخدمة والمدينة | DocSera',
			h1: 'ابحث حسب الخدمة',
			lead: 'الخدمات التي سجّلها الأطباء والعيادات في ملفاتهم على DocSera، حسب المدينة.',
			description: 'ابحث عن عيادة حسب الخدمة والمدينة على DocSera: الخدمات التي سجّلها الأطباء في ملفاتهم، مع العنوان، رقم العيادة وحجز موعد.',
			crumbs: [HUB, SERVICES_HUB], doctors: [],
			siblings: [
				...[...svcInCity.keys()].sort().map((c) => ({ heading: `خدمات في ${cityNames.get(c)}`, links: svcInCity.get(c)!.map((x) => x.link) })),
				...(countryLinks.length ? [{ heading: 'في كل سوريا', links: countryLinks }] : []),
			],
		});
	}

	for (const specSeg of specs) {
		const inSpec = bySpec.get(specSeg)!;
		const spec = common(inSpec.map((r) => r.spec));
		const noun = searchNoun(common(inSpec.map((r) => text(r.d.specialty_key))), spec);
		const specPath = `/doctors/${specSeg}/`;
		const specCrumb: Link = { name: spec, path: specPath };
		const byCity = grouped(inSpec, (r) => r.citySeg);
		const cities = [...byCity.keys()].sort();
		const cityLinks: Link[] = [];

		for (const citySeg of cities) {
			const inCity = byCity.get(citySeg)!;
			const city = common(inCity.map((r) => r.city));
			const cityPath = `${specPath}${citySeg}/`;
			const cityCrumb: Link = { name: city, path: cityPath };
			cityLinks.push({ name: `${noun} في ${city}`, path: cityPath });

			const byArea = grouped(inCity, (r) => (r.areaSeg === citySeg || r.areaSeg === segment(WOMEN) || r.areaSeg === segment(FRIDAY) ? '' : r.areaSeg));
			const areas = [...byArea.keys()].sort();
			const areaLinks: Link[] = areas.map((a) => ({ name: common(byArea.get(a)!.map((r) => r.area)), path: `${cityPath}${a}/` }));
			// «دكتورة …» and «… يوم الجمعة» are pages only when they narrow the city's list: the same
			// doctors under a second title would be the city's page twice.
			const narrows = (rs: typeof inCity) => (rs.length < inCity.length ? rs : []);
			const women = narrows(inCity.filter((r) => isWoman(r.d))), friday = narrows(inCity.filter((r) => opensFriday(r.d)));
			const more: Link[] = [
				...(women.length ? [{ name: `${feminine(noun)} في ${city}`, path: `${cityPath}${WOMEN}/` }] : []),
				...(friday.length ? [{ name: `${noun} يفتح يوم الجمعة في ${city}`, path: `${cityPath}${FRIDAY}/` }] : []),
			];
			// Other specialties in the same city.
			const others: Link[] = specs.filter((s) => s !== specSeg && bySpec.get(s)!.some((r) => r.citySeg === citySeg)).map((s) => {
				const rs = bySpec.get(s)!;
				return { name: `${searchNoun(common(rs.map((r) => text(r.d.specialty_key))), common(rs.map((r) => r.spec)))} في ${city}`, path: `/doctors/${s}/${citySeg}/` };
			});
			const around = (self: string) => [
				{ heading: `مناطق ${city}`, links: areaLinks.filter((l) => l.path !== self) },
				{ heading: 'بحث أدق', links: more.filter((l) => l.path !== self) },
				{ heading: `خدمات في ${city}`, links: (svcInCity.get(citySeg) || []).filter((x) => inCity.some((r) => x.tokens.has(r.d.public_token))).map((x) => x.link) },
				{ heading: `اختصاصات أخرى في ${city}`, links: others },
			].filter((g) => g.links.length);

			pages.push({
				path: cityPath, kind: 'city',
				title: `${noun} في ${city} — العنوان، رقم العيادة والحجز | DocSera`,
				h1: `${noun} في ${city}`,
				lead: `أطباء وعيادات ${spec} في ${city} على DocSera: ${OFFERS}.`,
				description: `${noun} في ${city}: أطباء وعيادات ${spec} على DocSera — ${OFFERS}.`,
				crumbs: [HUB, specCrumb, cityCrumb], doctors: inCity.map((r) => r.d), siblings: around(cityPath),
			});
			for (const a of areas) {
				const inArea = byArea.get(a)!, area = common(inArea.map((r) => r.area)), path = `${cityPath}${a}/`;
				pages.push({
					path, kind: 'area',
					title: `${noun} في ${area}، ${city} — العنوان، رقم العيادة والحجز | DocSera`,
					h1: `${noun} في ${area}`,
					lead: `أطباء وعيادات ${spec} في ${area}، ${city} على DocSera: ${OFFERS}.`,
					description: `${noun} في ${area}، ${city}: أطباء وعيادات ${spec} على DocSera — ${OFFERS}.`,
					crumbs: [HUB, specCrumb, cityCrumb, { name: area, path }], doctors: inArea.map((r) => r.d),
					siblings: [{ heading: `كل ${city}`, links: [{ name: `${noun} في ${city}`, path: cityPath }] }, ...around(path)],
				});
			}
			if (women.length) {
				const path = `${cityPath}${WOMEN}/`, name = `${feminine(noun)} في ${city}`;
				pages.push({
					path, kind: 'women', title: `${name} — العنوان، رقم العيادة والحجز | DocSera`, h1: name,
					lead: `طبيبات ${spec} في ${city} على DocSera: لكل طبيبة عنوان عيادتها، رقمها، أوقات الدوام، وحجز موعد مباشرة.`,
					description: `${name}: طبيبات ${spec} على DocSera — العنوان، رقم العيادة، أوقات الدوام وحجز موعد.`,
					crumbs: [HUB, specCrumb, cityCrumb, { name: 'طبيبات', path }], doctors: women.map((r) => r.d),
					siblings: [{ heading: `كل ${city}`, links: [{ name: `${noun} في ${city}`, path: cityPath }] }, ...around(path)],
				});
			}
			if (friday.length) {
				const path = `${cityPath}${FRIDAY}/`, name = `${noun} يفتح يوم الجمعة في ${city}`;
				pages.push({
					path, kind: 'friday', title: `${name} — العنوان، رقم العيادة والحجز | DocSera`, h1: name,
					lead: `عيادات ${spec} في ${city} التي تستقبل المرضى يوم الجمعة، بحسب أوقات الدوام المسجّلة على DocSera.`,
					description: `${name}: عيادات ${spec} التي تعمل يوم الجمعة على DocSera — العنوان، رقم العيادة وأوقات الدوام.`,
					crumbs: [HUB, specCrumb, cityCrumb, { name: 'يوم الجمعة', path }], doctors: friday.map((r) => r.d),
					siblings: [{ heading: `كل ${city}`, links: [{ name: `${noun} في ${city}`, path: cityPath }] }, ...around(path)],
				});
			}
		}

		// The questions patients ask about this specialty, answered by its doctors in their profiles.
		const qa = answered(inSpec.map((r) => r.d)), qLink: Link = { name: `أسئلة شائعة عن ${spec}`, path: `${specPath}${QUESTIONS}/` };
		if (qa.length) {
			pages.push({
				path: qLink.path, kind: 'questions',
				title: `أسئلة وأجوبة عن ${spec} — بأقلام الأطباء | DocSera`,
				h1: qLink.name,
				lead: 'أسئلة يطرحها المرضى، وأجوبتها كما كتبها الأطباء في ملفاتهم على DocSera. كل جواب هو رأي الطبيب الذي كتبه، ولا يغني عن معاينته.',
				description: `أسئلة شائعة عن ${spec} وأجوبتها كما كتبها أطباء على DocSera، كل جواب باسم كاتبه.`,
				crumbs: [HUB, specCrumb, { name: 'أسئلة شائعة', path: qLink.path }],
				doctors: [...new Map(qa.map((x) => [x.doctor.public_token, x.doctor])).values()], qa,
				siblings: [{ heading: spec, links: [{ name: `${noun} في سوريا`, path: specPath }, ...cityLinks] }],
			});
		}

		pages.push({
			path: specPath, kind: 'specialty',
			title: `${noun} في سوريا — العنوان، رقم العيادة والحجز | DocSera`,
			h1: `${noun} في سوريا`,
			lead: `أطباء وعيادات ${spec} في سوريا على DocSera: ${OFFERS}.`,
			description: `${noun} في سوريا: أطباء وعيادات ${spec} على DocSera — ${OFFERS}.`,
			crumbs: [HUB, specCrumb], doctors: inSpec.map((r) => r.d),
			siblings: [{ heading: 'حسب المدينة', links: cityLinks }, { heading: 'أسئلة وأجوبة', links: qa.length ? [qLink] : [] }].filter((g) => g.links.length),
		});
		cityLinksOfHub.push({ heading: spec, links: [{ name: `${noun} في سوريا`, path: specPath }, ...cityLinks, ...(qa.length ? [qLink] : [])] });
	}

	pages.push({
		path: HUB.path, kind: 'hub',
		title: 'ابحث عن طبيب في سوريا — حسب الاختصاص والمنطقة | DocSera',
		h1: 'ابحث عن طبيبك',
		lead: 'الأطباء والعيادات على DocSera حسب الاختصاص والمدينة والمنطقة: العنوان، رقم العيادة، أوقات الدوام، وحجز موعد مباشرة.',
		description: 'ابحث عن طبيب في سوريا حسب الاختصاص والمدينة والمنطقة على DocSera: العنوان، رقم العيادة، أوقات الدوام وحجز موعد.',
		crumbs: [HUB], doctors: [],
		siblings: [...cityLinksOfHub, ...(svcInCity.size || countryLinks.length ? [{ heading: 'حسب الخدمة', links: [{ name: 'كل الخدمات', path: SERVICES_HUB.path }] }] : [])],
	});
	return pages.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** The city page and the neighbourhood page a doctor is on — the way up from his profile. */
export function listingsOf(doctor: Row, all: Listing[]): Listing[] {
	const token = doctor?.public_token;
	if (!token) return [];
	return all.filter((l) => (l.kind === 'city' || l.kind === 'area') && l.doctors.some((d) => d.public_token === token))
		.sort((a, b) => a.crumbs.length - b.crumbs.length);
}
