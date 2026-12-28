// The services people search for by name — «زراعة اسنان دمشق», «فيلر», «تبييض اسنان» — and
// how a clinic's own wording is read as one of them. A doctor is on a service's page only
// because of words he wrote himself, in his services or in his prices; nothing is assumed
// from his specialty. A wording that matches nothing here gets no page: add a line.
import { isDental, priceItems, serviceTitles, type PriceItem } from './profile-data.ts';

type Row = Record<string, any>;

export interface ServiceKind {
	/** The name the page is titled by. */
	name: string;
	/** Matched against the folded wording (see `fold`). */
	match: RegExp;
	/** A dental service: counted only for a dentist, or when the wording itself says teeth. */
	dental?: boolean;
}

export const SERVICE_KINDS: ServiceKind[] = [
	{ name: 'زراعة الأسنان', match: /زراع(?!.*شعر)/, dental: true },
	{ name: 'تقويم الأسنان', match: /تقويم/, dental: true },
	{ name: 'تبييض الأسنان', match: /تبييض|تبيض/, dental: true },
	{ name: 'تجميل الأسنان', match: /تجميل.*(اسنان|ابتسام)|ابتسام|هوليود|فينير|عدسات|لومينير/, dental: true },
	{ name: 'علاج العصب', match: /عصب|جذور|لبيه/, dental: true },
	{ name: 'علاج اللثة', match: /لثه|لثوي/, dental: true },
	{ name: 'أسنان الأطفال', match: /اطفال/, dental: true },
	{ name: 'قلع الأسنان وجراحة الفم', match: /قلع|ضرس العقل|جراح.*(فم|فك)/, dental: true },
	{ name: 'تركيب الأسنان', match: /تيجان|جسور|زيركون|بورسلان|تركيب/, dental: true },
	{ name: 'حشوات الأسنان', match: /حشو/, dental: true },
	{ name: 'تنظيف الأسنان', match: /تنظيف|تقليح/, dental: true },
	{ name: 'أطقم الأسنان', match: /اطقم|طقم/, dental: true },
	{ name: 'فيلر', match: /فيلر/ },
	{ name: 'بوتوكس', match: /بوتوكس|بوتكس/ },
	{ name: 'ليزر', match: /ليزر/ },
	{ name: 'العناية بالبشرة', match: /بشره|نضاره/ },
	{ name: 'زراعة الشعر', match: /زراع.*شعر/ },
	{ name: 'بلازما', match: /بلازما|prp/ },
	{ name: 'تقشير البشرة', match: /تقشير/ },
	{ name: 'ميزوثيرابي', match: /ميزو/ },
];

/** A wording with the spellings that differ only by habit folded together. */
export function fold(s: unknown): string {
	return (typeof s === 'string' ? s : '')
		.normalize('NFKC')
		.replace(/[\u064B-\u065F\u0670\u0640]/g, '')
		.replace(/[أإآٱ]/g, 'ا')
		.replace(/ى/g, 'ي')
		.replace(/ة/g, 'ه')
		.replace(/\s+/g, ' ')
		.trim()
		.toLowerCase();
}

const TEETH = /اسنان|سني/;

export interface Offered { kind: ServiceKind; /** His own wording, as he wrote it. */ words: string[]; prices: PriceItem[] }

/** The catalogue services a doctor's own services and prices name. */
export function servicesOf(d: Row): Offered[] {
	const titles = serviceTitles(d?.offered_services), prices = priceItems(d?.pricing);
	const dentist = isDental(d);
	const names = (kind: ServiceKind, text: string) => {
		const t = fold(text);
		return kind.match.test(t) && (!kind.dental || dentist || TEETH.test(t));
	};
	return SERVICE_KINDS.map((kind) => ({
		kind,
		words: titles.filter((t) => names(kind, t)).slice(0, 3),
		prices: prices.filter((p) => names(kind, p.service)).slice(0, 3),
	})).filter((o) => o.words.length || o.prices.length);
}
