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

// ----- The words a search result shows --------------------------------------------------------
// Written once here: the generator puts them in the page's head, and the page's script
// sets the same title, so a crawler that runs scripts reads what one that does not reads.
/** «أ، ب، وج». */
export const listed = (parts: string[]) => (parts.length < 2 ? parts.join('') : parts.slice(0, -1).join('، ') + '، و' + parts[parts.length - 1]);

/**
 * A `centers` row of type `solo` is a doctor's own clinic record, not a centre. The app
 * lists it nowhere (its search leaves `solo` out): the doctor's page IS that clinic's
 * page. So it gets no page of its own for search engines and no line in the sitemap.
 */
export const isOwnClinic = (c: any): boolean => clean(c?.type) === 'solo';

/**
 * The clinic's name when it says something the doctor's name does not («Smile AK», not
 * «عيادة الدكتور سامر عطالله»): the name a patient may search for instead of the doctor's.
 */
export function clinicBrand(d: any): string {
	const clinic = doctorPlace(d).clinic, last = clean(d.last_name);
	return clinic && !(last && clinic.includes(last)) ? clinic : '';
}

export function doctorHeadText(d: any): { title: string; description: string } {
	const shown = doctorFullName(d) || 'طبيب', spec = doctorSpecialty(d), place = doctorPlace(d);
	const brand = clinicBrand(d);
	const what = [spec, brand, place.city].filter(Boolean).join('، ');
	const has = [
		place.address && 'العنوان',
		hasHours(d.opening_hours) && 'ساعات العمل',
		serviceTitles(d.offered_services).length > 0 && 'الخدمات المقدمة',
		d.is_bookable_subscription === true && 'حجز المواعيد',
	].filter(Boolean) as string[];
	const lead = `ملف ${shown} على DocSera` + (spec ? ` — ${spec}` : '') + (place.city ? ` في ${place.city}` : '') + (brand ? ` (${brand})` : '');
	return { title: `${shown}${what ? ` — ${what}` : ''} | DocSera`, description: has.length ? `${lead}: ${listed(has)}.` : `${lead}.` };
}

export function centerHeadText(c: any, team: any[]): { title: string; description: string } {
	const name = centerName(c), label = centerTypeLabel(c), city = clean(parsed(c.address)?.city);
	const has = [
		centerAddress(c.address) && 'العنوان',
		hasHours(centerHours(c, team)) && 'ساعات العمل',
		team.length > 0 && 'الفريق الطبي',
		serviceTitles(c.offered_services).length > 0 && 'الخدمات المقدمة',
		team.some((d) => d.is_bookable_subscription === true) && 'حجز المواعيد',
	].filter(Boolean) as string[];
	const lead = `ملف ${name} على DocSera — ${label}` + (city ? ` في ${city}` : '');
	return { title: `${name} — ${[label, city].filter(Boolean).join('، ')} | DocSera`, description: has.length ? `${lead}: ${listed(has)}.` : `${lead}.` };
}
