// Which listing pages exist — «دكتور أسنان في القصور، دمشق» — and what each one says.
// A page exists only for a specialty and a place that a public doctor really has; nothing
// here ever counts doctors in words, or ranks them.
import { hasHours, parsed, ranges } from './profile-data.ts';

type Row = Record<string, any>;

export type ListingKind = 'hub' | 'specialty' | 'city' | 'area' | 'women' | 'friday';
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
const feminine = (noun: string) => noun
	.replace(/^دكتور(?=\s)/, 'دكتورة').replace(/^طبيب(?=\s)/, 'طبيبة').replace(/^معالج(?=\s)/, 'معالجة').replace(/^أخصائي(?=\s)/, 'أخصائية');

const isWoman = (d: Row) => /^(أنثى|انثى|female|f)$/i.test(text(d.gender));
const opensFriday = (d: Row) => hasHours(d.opening_hours) && !!ranges(parsed(d.opening_hours)?.fri);

const HUB: Link = { name: 'الأطباء', path: '/doctors/' };
const WOMEN = 'دكتورة', FRIDAY = 'الجمعة';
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

/**
 * Every listing page the public doctors support, in a stable order. A doctor without a
 * specialty is on none; without a city, only on his specialty's page; without a
 * neighbourhood, on the city's page.
 */
export function listings(doctors: Row[]): Listing[] {
	const pages: Listing[] = [];
	const rows = doctors.map((d) => {
		const address = parsed(d.address) || {};
		return { d, spec: text(d.specialty), specSeg: segment(d.specialty), city: placeName(address.city), citySeg: segment(address.city), area: placeName(address.neighborhood), areaSeg: segment(address.neighborhood) };
	}).filter((r) => r.specSeg);

	const bySpec = grouped(rows, (r) => r.specSeg);
	const specs = [...bySpec.keys()].sort();
	const cityLinksOfHub: { heading: string; links: Link[] }[] = [];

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
			const women = inCity.filter((r) => isWoman(r.d)), friday = inCity.filter((r) => opensFriday(r.d));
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

		pages.push({
			path: specPath, kind: 'specialty',
			title: `${noun} في سوريا — العنوان، رقم العيادة والحجز | DocSera`,
			h1: `${noun} في سوريا`,
			lead: `أطباء وعيادات ${spec} في سوريا على DocSera: ${OFFERS}.`,
			description: `${noun} في سوريا: أطباء وعيادات ${spec} على DocSera — ${OFFERS}.`,
			crumbs: [HUB, specCrumb], doctors: inSpec.map((r) => r.d),
			siblings: cityLinks.length ? [{ heading: 'حسب المدينة', links: cityLinks }] : [],
		});
		cityLinksOfHub.push({ heading: spec, links: [{ name: `${noun} في سوريا`, path: specPath }, ...cityLinks] });
	}

	pages.push({
		path: HUB.path, kind: 'hub',
		title: 'ابحث عن طبيب في سوريا — حسب الاختصاص والمنطقة | DocSera',
		h1: 'ابحث عن طبيبك',
		lead: 'الأطباء والعيادات على DocSera حسب الاختصاص والمدينة والمنطقة: العنوان، رقم العيادة، أوقات الدوام، وحجز موعد مباشرة.',
		description: 'ابحث عن طبيب في سوريا حسب الاختصاص والمدينة والمنطقة على DocSera: العنوان، رقم العيادة، أوقات الدوام وحجز موعد.',
		crumbs: [HUB], doctors: [], siblings: cityLinksOfHub,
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
