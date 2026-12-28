// How a doctor's / centre's row is read: names, address, hours, services, languages.
//
// No DOM and no `import.meta.env` in this file. The browser uses it through
// profile-card.ts, and the profile-page generator (src/scripts/entity-pages.ts) uses it
// in Node to write the same words into the HTML a search engine reads. One reading of a
// row, so the page a crawler gets and the page a visitor sees cannot drift apart.

/** A column that may hold its value or the value's JSON text. */
export function parsed(raw: any): any {
	if (typeof raw !== 'string') return raw;
	try { return JSON.parse(raw); } catch { return raw; }
}

export function stringList(raw: any): string[] {
	const list = parsed(raw);
	if (!Array.isArray(list)) return [];
	return list.map((x) => String(x ?? '').trim()).filter((x) => x && x.toLowerCase() !== 'null');
}

const clean = (s: any) => {
	const t = String(s ?? '').trim();
	return t.toLowerCase() === 'null' ? '' : t;
};

// ----- The app's placeholder rule: a photo or an approved illustration, never initials ------
export const isPhysician = (d: any) => ['د.', '.د', 'dr.', 'د', 'doctor'].includes(String(d.title || '').toLowerCase().trim());

export function placeholderFor(d: any): string {
	const g = String(d.gender || '').toLowerCase().trim();
	const male = g === 'ذكر' || g === 'male';
	const hijab = !male && String(d.placeholder_style || '').toLowerCase().trim() === 'hijab';
	const who = isPhysician(d) ? 'doctor' : 'specialist';
	return `/images/placeholders/ph_${who}_${male ? 'male' : hijab ? 'female_hijab' : 'female'}.svg`;
}

export const CENTER_PLACEHOLDER = '/images/placeholders/ph_center.svg';

// ----- A doctor -----------------------------------------------------------------------------
/** «د. الاسم الأوسط الكنية», or '' when the row has no name at all. */
export function doctorFullName(d: any): string {
	return [d.title, d.first_name, d.middle_name, d.last_name].map(clean).filter(Boolean).join(' ');
}

// The name in Latin letters (`doctors.name_latin`): 2–80 of Latin letters — A–Z and the accented
// letters of European languages («é», «ç», «ö», «ğ»: U+00C0–U+017E without «×» and «÷») — space,
// «.», «'», «-», with at least one letter. No other script, no digit, no symbol. The server holds the same rule; the site shows a stored value only when it
// passes it here too. A server without the column sends no key: that is «no Latin name».
const LATIN_LETTER = 'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u017E';
const LATIN_NAME_RE = new RegExp(`^[${LATIN_LETTER} .'-]+$`), LATIN_LETTER_RE = new RegExp(`[${LATIN_LETTER}]`);
export const cleanLatinName = (typed: unknown): string | null => (typeof typed === 'string' ? typed.normalize('NFC').replace(/\s+/g, ' ').trim() : '') || null;
export const isValidLatinName = (c: string | null): boolean => c === null || (c.length >= 2 && c.length <= 80 && LATIN_NAME_RE.test(c) && LATIN_LETTER_RE.test(c));

/** The doctor's Latin name as it may be shown, or ''. */
export function doctorLatinName(d: any): string {
	const c = cleanLatinName(d?.name_latin);
	return c !== null && isValidLatinName(c) ? c : '';
}

export function doctorSpecialty(d: any): string {
	return clean(d.specialty) || (Array.isArray(d.specialties) && d.specialties.length > 0 ? clean(d.specialties[0]) : '');
}

/**
 * «street، zone، city». `street` is what the doctor typed; `neighborhood` is the search
 * zone he picked for the patient app's area filter (since Pro doc 140 a required choice
 * from the city's list, or a name typed under «أخرى»), so it is printed inside the
 * address, between the street and the city. It is left out when the street already names
 * it («شارع القصاع» + «القصاع» prints once) or when it is the city itself; the city is
 * left out when it equals the street.
 */
export function doctorAddress(raw: any): string {
	const addr = parsed(raw);
	if (!addr || typeof addr !== 'object') return '';
	const street = clean(addr.street), zone = clean(addr.neighborhood), city = clean(addr.city);
	const parts: string[] = [];
	if (street) parts.push(street);
	if (zone && !street.includes(zone) && zone !== city) parts.push(zone);
	if (city && city !== street) parts.push(city);
	return parts.join('، ');
}

/** What the card and the place section print for a doctor's place of work. */
export function doctorPlace(d: any): { clinic: string; address: string; city: string; where: string; title: string; sub: string } {
	const clinic = clean(d.clinic), address = doctorAddress(d.address), city = clean(parsed(d.address)?.city);
	const where = (clinic && city && !clinic.includes(city) ? `${clinic}، ${city}` : clinic || city) || address;
	return { clinic, address, city, where, title: clinic || address, sub: clinic ? address : '' };
}

/** The three tags of the app's profile header, under the same conditions. */
export function doctorTags(d: any): string[][] {
	const bookable = d.is_bookable_subscription === true, verified = d.verification_status === 'verified';
	return [
		bookable && d.require_confirmation === false ? ['bolt', 'حجز فوري'] : null,
		verified ? ['check', isPhysician(d) ? 'طبيب موثّق' : 'مختص موثّق'] : null,
		bookable && d.messages_enabled === true && d.is_messageable_subscription === true ? ['msg', 'يستقبل الرسائل'] : null,
	].filter(Boolean) as string[][];
}

export const nameFontSize = (shown: string) => (shown.length > 26 ? 23 : shown.length > 19 ? 26 : 31);

/** `uuid/profile/file.ext` → its public URL (slashes kept, each segment escaped). */
export function storageUrl(api: string, bucket: string, path: string): string {
	return api + '/storage/v1/object/public/' + bucket + '/' + path.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

export function doctorPhotoUrl(api: string, d: any): string {
	const path = clean(d.doctor_image);
	return !path ? '' : path.startsWith('http') ? path : storageUrl(api, 'doctor', path);
}

// ----- A centre -----------------------------------------------------------------------------
// Raw type slugs from centers.type → Arabic labels. 'solo' and 'clinic' are the only
// values seen in real data today (most "centers" in this DB are single-doctor solo
// practices); the rest are anticipated types kept here so future records render without
// code changes. Unknown / empty falls back to «عيادة», the most common case in production.
export const TYPE_LABELS: Record<string, string> = {
	solo: 'عيادة',
	clinic: 'عيادة',
	medical_center: 'مركز طبي',
	hospital: 'مستشفى',
	polyclinic: 'مجمع عيادات',
	dental_center: 'مركز أسنان',
	dental_clinic: 'عيادة أسنان',
	lab: 'مختبر',
	laboratory: 'مختبر',
	imaging: 'مركز تصوير شعاعي',
	pharmacy: 'صيدلية',
};

export const centerName = (c: any) => clean(c.name) || 'مركز طبي';

/** A known slug's label, the raw value when it already reads as words, else «عيادة». */
export function centerTypeLabel(c: any): string {
	const raw = clean(c.type);
	return TYPE_LABELS[raw] || (raw && !/^[a-z_]+$/.test(raw) ? raw : 'عيادة');
}

/** «street، zone، city», the zone without its «(…)» note and never twice (Pro doc 140). */
export function centerAddress(raw: any): string {
	const addr = parsed(raw);
	if (!addr || typeof addr !== 'object') return '';
	const street = clean(addr.street), hood = clean(addr.neighborhood).replace(/\s*\([^)]*\)\s*$/, '').trim(), city = clean(addr.city);
	const parts: string[] = [];
	if (street) parts.push(street);
	if (hood && !street.includes(hood) && hood !== city) parts.push(hood);
	if (city) parts.push(city);
	return parts.join('، ');
}

export const centerNameFontSize = (name: string) => (name.length > 30 ? 20 : name.length > 22 ? 23 : 27);

export function centerImageUrl(api: string, c: any): string {
	const path = clean(c.center_image), logo = clean(c.logo_url);
	if (path) return storageUrl(api, 'center-images', path);
	return !logo ? '' : logo.startsWith('http') ? logo : storageUrl(api, 'center-images', logo);
}

/** A centre's own hours; for a one-doctor practice, that doctor's hours at this place. */
export function centerHours(c: any, team: any[]): any {
	if (hasHours(c.opening_hours)) return c.opening_hours;
	if (team.length !== 1) return null;
	if (hasHours(team[0].center_opening_hours)) return team[0].center_opening_hours;
	return team[0].center_kind === 'visiting' ? null : team[0].opening_hours;
}

// ----- Sections both pages share ------------------------------------------------------------
export function bioText(value: any): string {
	let d = value;
	if (typeof d === 'string') {
		try { d = JSON.parse(d); } catch { return /^[…\.\s]*$/.test(d) ? '' : d.trim(); }
	}
	const ops = (x: any) => (Array.isArray(x) ? x : (x?.ops || []))
		.map((o: any) => (typeof o?.insert === 'string' ? o.insert : ''))
		.join('');
	const text = Array.isArray(d?.parts)
		? d.parts.map((p: any) => ops(p?.delta).trim()).filter(Boolean).join('\n\n')
		: ops(d).trim();
	return /^[…\.\s]*$/.test(text) ? '' : text;
}

/** A bio this long is shown clamped, with «عرض المزيد». */
export const BIO_CLAMP = 230;
/** Services past this many wait behind «عرض الكل». */
export const SERVICES_SHOWN = 6;

export const DAYS: [string, string][] = [['sat', 'السبت'], ['sun', 'الأحد'], ['mon', 'الاثنين'], ['tue', 'الثلاثاء'], ['wed', 'الأربعاء'], ['thu', 'الخميس'], ['fri', 'الجمعة']];

export function clock(t: string): string {
	const [h, m] = String(t).split(':').map(Number);
	if (!Number.isFinite(h)) return '';
	const pm = h >= 12 && h < 24;
	return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${pm ? 'م' : 'ص'}`;
}

export function ranges(list: any): string {
	if (!Array.isArray(list)) return '';
	return list.map((x: any) => (x?.from && x?.to ? `${clock(x.from)} – ${clock(x.to)}` : '')).filter(Boolean).join('،  ');
}

export function hasHours(raw: any): boolean {
	const hours = parsed(raw);
	return !!hours && typeof hours === 'object' && DAYS.some(([k]) => ranges(hours[k]));
}

/** The week as the page prints it: one [day, «9:00 ص – 2:00 م» | «مغلق»] per day. */
export function weekLines(raw: any): [string, string, string][] {
	const hours = parsed(raw);
	return DAYS.map(([key, label]) => [key, label, ranges(hours?.[key]) || 'مغلق']);
}

export function serviceTitles(v: any): string[] {
	let d = v;
	if (typeof d === 'string') {
		try { d = JSON.parse(d); } catch { return []; }
	}
	if (Array.isArray(d)) return d.map((x: any) => (typeof x === 'string' ? x : x?.title || '')).map((s: string) => s.trim()).filter(Boolean);
	if (d && typeof d === 'object') return Object.keys(d).map((s) => s.trim()).filter(Boolean);
	return [];
}

export const LANGS: Record<string, string> = { ar: 'العربية', en: 'الإنجليزية', fr: 'الفرنسية', de: 'الألمانية', ru: 'الروسية', tr: 'التركية', es: 'الإسبانية', it: 'الإيطالية', fa: 'الفارسية', ku: 'الكردية', hy: 'الأرمنية' };

export const languageNames = (v: any) => stringList(v).map((x) => LANGS[x.toLowerCase()] || x);

/** A usable map point, or null (missing, not a number, or the 0,0 placeholder). */
export function mapPoint(location: any): { lat: number; lng: number } | null {
	const point = parsed(location);
	const lat = Number(point?.lat), lng = Number(point?.lng);
	const has = point?.lat != null && point?.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
	return has ? { lat, lng } : null;
}

export const mapsUrl = (p: { lat: number; lng: number }) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;

// ----- The clinic's public numbers ------------------------------------------------------------
export interface ContactNumber { text: string; tel: string; kind: 'mobile' | 'landline' }

const digits = (v: any) => String(v ?? '').replace(/[^0-9]/g, '');
const group = (n: string) => (n.length === 7 ? `${n.slice(0, 3)} ${n.slice(3)}` : n.length === 6 ? `${n.slice(0, 3)} ${n.slice(3)}` : n);

/** A Syrian number as stored (00963…, +963…, 0…, or bare) → its national digits without the leading 0. */
function national(raw: string): string {
	let n = digits(raw);
	if (n.startsWith('00963')) n = n.slice(5);
	else if (n.startsWith('963') && n.length > 10) n = n.slice(3);
	return n.replace(/^0+/, '');
}

function numberOf(cityCode: any, raw: any): ContactNumber | null {
	const cc = digits(cityCode).replace(/^0+/, '');
	const typed = digits(raw);
	if (!typed) return null;
	// A local number typed without its city code can only be dialled as it is.
	if (!cc && !typed.startsWith('0') && typed.length >= 6 && typed.length <= 7) return { text: group(typed), tel: typed, kind: 'landline' };
	const n = cc ? cc + national(typed) : national(typed);
	if (n.length < 8 || n.length > 10) return null;
	if (n.length === 9 && n.startsWith('9')) return { text: `0${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`, tel: '+963' + n, kind: 'mobile' };
	const text = cc ? `0${cc} ${group(n.slice(cc.length))}` : '0' + n;
	return { text, tel: '+963' + n, kind: 'landline' };
}

export const phoneLabel = (kind: ContactNumber['kind']) => (kind === 'mobile' ? 'موبايل' : 'هاتف العيادة');

/**
 * The numbers a clinic published for patients, mobile first — the same columns and order as
 * the app's contact card. Never the account's sign-in number (`phone_number`).
 */
export function contactNumbers(row: any, entity: 'doctor' | 'center'): ContactNumber[] {
	const out: ContactNumber[] = [];
	const add = (n: ContactNumber | null) => { if (n && !out.some((x) => x.tel === n.tel) && out.length < 4) out.push(n); };
	add(numberOf('', entity === 'doctor' ? row?.contact_mobile : row?.mobile_number));
	const list = parsed(entity === 'doctor' ? row?.contact_phones : row?.phones);
	if (Array.isArray(list)) list.forEach((p: any) => { if (p && typeof p === 'object') add(numberOf(p.city_code, p.number)); });
	return out;
}

const DENTAL_KEY = /dent|orthodon|endodon|periodon|prosthodon|pedodon|maxillofac|^oral/i;
/** A dentist of any kind: by the app's specialty key, or by the specialty's own words. */
export const isDental = (d: any): boolean => DENTAL_KEY.test(String(d?.specialty_key || '')) || /أسنان|اسنان/.test(doctorSpecialty(d));

// ----- Prices and questions -------------------------------------------------------------------
const plain = (v: unknown) => {
	const t = (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
	return t.toLowerCase() === 'null' ? '' : t;
};
const list = (v: any): any => {
	if (typeof v !== 'string') return v;
	try { return JSON.parse(v); } catch { return null; }
};

export interface PriceItem { service: string; text: string; currency: string; value?: number }
const CURRENCY: Record<string, string> = { SYP: 'ل.س', USD: 'دولار' };
/**
 * `doctors.pricing` — `[{service, amount, currency}]` — as the app's «أسعار الخدمات» shows
 * it. Only a row with both a service and an amount is a price. `value` is set when the
 * amount is a plain number; `text` is what a person reads («150,000 ل.س»).
 */
export function priceItems(v: any): PriceItem[] {
	const d = list(v);
	if (!Array.isArray(d)) return [];
	return d.filter((x) => x && typeof x === 'object').map((x) => {
		const service = plain(x.service).slice(0, 120), amount = plain(x.amount).slice(0, 40);
		const currency = plain(x.currency).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
		const digits = amount.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[,٬\s]/g, '');
		const value = /^\d{1,12}(\.\d{1,2})?$/.test(digits) ? Number(digits) : undefined;
		const shown = value !== undefined ? value.toLocaleString('en-US') : amount;
		return { service, currency, value, text: amount ? [shown, CURRENCY[currency] || currency].filter(Boolean).join(' ') : '' };
	}).filter((i) => i.service && i.text).slice(0, 30);
}

export interface FaqItem { q: string; a: string }
/** `doctors.faqs` — `{question: answer}` — the questions that have an answer. */
export function faqItems(v: any): FaqItem[] {
	const d = list(v);
	const pairs: [unknown, unknown][] = Array.isArray(d)
		? d.filter((x) => x && typeof x === 'object').map((x) => [x.question ?? x.q, x.answer ?? x.a])
		: d && typeof d === 'object' ? Object.entries(d) : [];
	return pairs.map(([q, a]) => ({ q: plain(q).slice(0, 200), a: plain(a).slice(0, 1500) })).filter((i) => i.q && i.a).slice(0, 20);
}

// ----- The words a search result shows --------------------------------------------------------
// Written once here: the generator puts them in the page's head, and the page's script
// sets the same title, so a crawler that runs scripts reads what one that does not reads.
/** «أ، ب، وج». */
export const listed = (parts: string[]) => (parts.length < 2 ? parts.join('') : parts.slice(0, -1).join('، ') + '، و' + parts[parts.length - 1]);

export function doctorHeadText(d: any): { title: string; description: string } {
	const full = doctorFullName(d), spec = doctorSpecialty(d), place = doctorPlace(d);
	// «د. سامي النجار (Sami Al-Najjar)»: once, right after the name — never after a bare «طبيب».
	const latin = full ? doctorLatinName(d) : '';
	const shown = full || 'طبيب', named = latin ? `${shown} (${latin})` : shown;
	const what = [spec, place.city].filter(Boolean).join('، ');
	const has = [
		contactNumbers(d, 'doctor').length > 0 && 'رقم العيادة',
		place.address && 'العنوان',
		hasHours(d.opening_hours) && 'ساعات العمل',
		serviceTitles(d.offered_services).length > 0 && 'الخدمات المقدمة',
		priceItems(d.pricing).length > 0 && 'أسعار الخدمات',
		d.is_bookable_subscription === true && 'حجز المواعيد',
	].filter(Boolean) as string[];
	const lead = `ملف ${named} على DocSera` + (spec ? ` — ${spec}` : '') + (place.city ? ` في ${place.city}` : '');
	return { title: `${named}${what ? ` — ${what}` : ''} | DocSera`, description: has.length ? `${lead}: ${listed(has)}.` : `${lead}.` };
}

export function centerHeadText(c: any, team: any[]): { title: string; description: string } {
	const name = centerName(c), label = centerTypeLabel(c), city = clean(parsed(c.address)?.city);
	const has = [
		contactNumbers(c, 'center').length > 0 && 'رقم العيادة',
		centerAddress(c.address) && 'العنوان',
		hasHours(centerHours(c, team)) && 'ساعات العمل',
		team.length > 0 && 'الفريق الطبي',
		serviceTitles(c.offered_services).length > 0 && 'الخدمات المقدمة',
		team.some((d) => d.is_bookable_subscription === true) && 'حجز المواعيد',
	].filter(Boolean) as string[];
	const lead = `ملف ${name} على DocSera — ${label}` + (city ? ` في ${city}` : '');
	return { title: `${name} — ${[label, city].filter(Boolean).join('، ')} | DocSera`, description: has.length ? `${lead}: ${listed(has)}.` : `${lead}.` };
}
