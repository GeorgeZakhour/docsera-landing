// A doctor's name as patients write it in a search box.
//
// His page shows the name as he registered it: «د. أحمد سرّي العالول» — the short title, his
// father's name in the middle. A patient writes «الطبيب أحمد العالول» or «الدكتور أحمد العالول»:
// the whole word, no father's name. A search for «الطبيب أحمد العالول» did not return his page
// (founder, 2026-12-29) while «الدكتور أحمد العالول» did — the page never had «الطبيب» next to his name.
// So the page says it once in a sentence a visitor can read, and the data names the same forms.
//
// «الدكتور» / «الطبيب» are written only for a physician title AND a stated gender: a specialist
// whose title is not «د.» is never called a doctor here, and a doctor whose gender the row does
// not state is not given a gendered word.
import { contactNumbers, doctorFullName, doctorPlace, doctorSpecialty, hasHours, isPhysician, listed } from './profile-data.ts';
import { feminine, searchNoun } from './listing-data.ts';

const clean = (s: unknown) => {
	const t = String(s ?? '').replace(/\s+/g, ' ').trim();
	return t.toLowerCase() === 'null' ? '' : t;
};
/** Without the short vowels, the shadda and the stretch: «سرّي» → «سري». */
const bare = (s: string) => s.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
const sex = (d: any): 'f' | 'm' | '' => {
	const g = clean(d?.gender);
	return /^(أنثى|انثى|female|f)$/i.test(g) ? 'f' : /^(ذكر|male|m)$/i.test(g) ? 'm' : '';
};
const WORDS = { m: ['الدكتور', 'الطبيب', 'دكتور'], f: ['الدكتورة', 'الطبيبة', 'دكتورة'] };

/** «أحمد العالول»: first and family name, no title, no father's name. '' without both. */
export function doctorShortName(d: any): string {
	const first = clean(d?.first_name), last = clean(d?.last_name);
	return first && last ? `${first} ${last}` : '';
}

/** The other ways his name is written (for the data): never the name the page already shows. */
export function doctorSpokenNames(d: any): string[] {
	const short = doctorShortName(d);
	if (!short) return [];
	const long = [d.first_name, d.middle_name, d.last_name].map(clean).filter(Boolean).join(' ');
	const s = sex(d), words = isPhysician(d) && s ? WORDS[s] : [];
	const shown = doctorFullName(d);
	const names = [...words.map((w) => `${w} ${short}`), short, long].flatMap((n) => [n, bare(n)]);
	return [...new Set(names)].filter((n) => n && n !== shown).slice(0, 8);
}

/** Two plain sentences for the page: who he is, and what this page holds. '' without a name. */
export function doctorIntro(d: any): string {
	const short = doctorShortName(d);
	if (!short) return '';
	const s = sex(d), doctor = isPhysician(d) && s !== '';
	const spec = doctorSpecialty(d), place = doctorPlace(d);
	// «دكتور أسنان» is how it is searched; in a sentence after «الدكتور» it reads «طبيب أسنان».
	const noun = searchNoun(d.specialty_key, '').replace(/^دكتور(?=\s)/, 'طبيب');
	const what = noun && s ? (s === 'f' ? feminine(noun) : noun) : spec ? `اختصاص ${spec}` : '';
	const who = doctor ? `${s === 'f' ? 'الدكتورة' : 'الدكتور'} ${short}` : short;
	const again = doctor ? `${s === 'f' ? 'الطبيبة' : 'الطبيب'} ${short}` : short;
	const has = [
		contactNumbers(d, 'doctor').length > 0 && 'رقمها',
		place.address && 'عنوانها',
		hasHours(d.opening_hours) && 'ساعات عملها',
		d.is_bookable_subscription === true && 'حجز موعد',
	].filter(Boolean) as string[];
	const first = `${who}${what ? `، ${what}` : ''}${place.city ? ` في ${place.city}` : ''}.`;
	const second = has.length ? `في هذه الصفحة عيادة ${again}: ${listed(has)}.` : `هذه صفحة ${again} على DocSera.`;
	return `${first} ${second}`;
}
