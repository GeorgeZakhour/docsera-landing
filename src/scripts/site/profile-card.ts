// What the doctor and centre pages share: the 3D card (tilt, depth, sheen, the turn to its
// QR), the booking sheet, and the profile sections that read the same columns.

export const byData = (name: string) => document.querySelector(`[data-${name}]`) as HTMLElement;

export function showSec(name: string, on: boolean) {
	const el = document.querySelector<HTMLElement>(`[data-sec="${name}"]`);
	if (el) el.hidden = !on;
}

export function showChip(name: string, on: boolean) {
	const el = document.querySelector<HTMLElement>(`[data-chip="${name}"]`);
	if (el) el.hidden = !on;
}

// The reading of a row (names, address, hours, services…) lives in profile-data.ts, which
// the profile-page generator shares; this file only draws it.
import { BIO_CLAMP, SERVICES_SHOWN, bioText, clock, contactNumbers, doctorLatinName, faqItems, hasHours, priceItems, languageNames, mapPoint, mapsUrl, parsed, phoneLabel, ranges, serviceTitles, weekLines } from './profile-data.ts';
import { fireReach } from '../reach.ts';
import { sameSocialLinks, socialTiles, type SocialLogos, type SocialNetwork } from './social-links.ts';

export { hasHours, isPhysician, parsed, placeholderFor, stringList } from './profile-data.ts';

// ----- Sections: each one stays hidden when the profile left it empty ----------
export function renderBio(value: any) {
	const text = bioText(value);
	showSec('bio', !!text);
	if (!text) return;
	const el = byData('bio'), more = byData('bio-more');
	el.textContent = text;
	more.hidden = text.length < BIO_CLAMP;
	el.classList.toggle('short', text.length >= BIO_CLAMP);
	more.onclick = () => { el.classList.remove('short'); more.hidden = true; };
}

const minutes = (t: string) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };

export function renderHours(raw: any) {
	const hours = parsed(raw);
	const any = hasHours(hours);
	showSec('hours', any);
	showChip('hours', any);
	if (!any) return;
	const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Damascus', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
	const get = (k: string) => parts.find((p) => p.type === k)?.value || '';
	const today = get('weekday').toLowerCase(), nowM = Number(get('hour')) * 60 + Number(get('minute'));
	const list: any[] = Array.isArray(hours[today]) ? hours[today].filter((x: any) => x?.from && x?.to) : [];
	const open = list.find((x) => nowM >= minutes(x.from) && nowM < minutes(x.to));
	const next = list.find((x) => nowM < minutes(x.from));
	const status = open ? `مفتوح حتى ${clock(open.to)}` : next ? `يفتح اليوم ${clock(next.from)}` : 'مغلق الآن';
	const pill = byData('now');
	pill.textContent = status;
	pill.classList.toggle('on', !!open);
	byData('today').textContent = ranges(list) || 'مغلق';
	byData('chip-hours-k').textContent = open ? 'مفتوح الآن' : 'اليوم';
	byData('chip-hours').textContent = open ? `حتى ${clock(open.to)}` : next ? `يفتح ${clock(next.from)}` : (list.length ? 'انتهى الدوام' : 'مغلق');
	const week = byData('week');
	week.replaceChildren();
	weekLines(hours).forEach(([key, label, text]) => {
		const line = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
		if (key === today) line.className = 'is-today';
		dt.textContent = label;
		dd.textContent = text;
		line.append(dt, dd);
		week.append(line);
	});
}

// Every service is in the page (a search engine reads them all); past the first few they
// wait behind «عرض الكل», hidden by the `short` class.
export function renderServices(v: any) {
	const items = serviceTitles(v);
	showSec('services', items.length > 0);
	showChip('svc', items.length > 0);
	if (!items.length) return;
	const chip = document.querySelector<HTMLElement>('[data-chip-svc]');
	if (chip) chip.textContent = items[0];
	const ul = byData('services'), more = byData('svc-more');
	ul.replaceChildren(...items.map((t) => {
		const li = document.createElement('li');
		li.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.600 4.600L19 7.600"/></svg>';
		li.append(document.createTextNode(t));
		return li;
	}));
	const many = items.length > SERVICES_SHOWN;
	ul.classList.toggle('short', many);
	more.hidden = !many;
	more.onclick = () => { ul.classList.remove('short'); more.hidden = true; };
}

/** «أسعار الخدمات»: the clinic's own list, as the app shows it. */
export function renderPrices(v: any) {
	const items = priceItems(v);
	showSec('prices', items.length > 0);
	byData('prices').replaceChildren(...items.map((i) => {
		const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
		dt.textContent = i.service;
		dd.textContent = i.text;
		row.append(dt, dd);
		return row;
	}));
}

/** «أسئلة شائعة»: every answer is in the page; a question opens its own. */
export function renderFaqs(v: any) {
	const items = faqItems(v);
	showSec('faqs', items.length > 0);
	byData('faqs').replaceChildren(...items.map((f) => {
		const d = document.createElement('details'), q = document.createElement('summary'), a = document.createElement('p');
		q.textContent = f.q;
		a.textContent = f.a;
		d.append(q, a);
		return d;
	}));
}

export function renderLanguages(v: any) {
	const list = languageNames(v);
	showSec('langs', list.length > 0);
	byData('langs').replaceChildren(...list.map((l) => { const s = document.createElement('span'); s.textContent = l; return s; }));
}

export function setMapLink(location: any) {
	const point = mapPoint(location), map = byData('map-link') as HTMLAnchorElement;
	map.hidden = !point;
	if (point) map.href = mapsUrl(point);
}

/** «رقم العيادة»: the numbers the clinic published, and the call button on the first. */
export function renderContact(row: any, entity: 'doctor' | 'center') {
	const numbers = contactNumbers(row, entity);
	showSec('call', numbers.length > 0);
	if (!numbers.length) return;
	(byData('call') as HTMLAnchorElement).href = 'tel:' + numbers[0].tel;
	byData('phones').replaceChildren(...numbers.map((n) => {
		const li = document.createElement('li'), a = document.createElement('a'), label = document.createElement('span');
		a.href = 'tel:' + n.tel;
		a.dir = 'ltr';
		a.textContent = n.text;
		label.textContent = phoneLabel(n.kind);
		li.append(a, label);
		return li;
	}));
}

/** The doctor's / centre's social accounts, one tile each; the card hides without any. */
export function renderSocial(row: any) {
	const logos: SocialLogos = {};
	document.querySelector<HTMLTemplateElement>('template[data-social-logos]')?.content.querySelectorAll<HTMLImageElement>('img[data-logo]')
		.forEach((img) => { logos[img.dataset.logo as SocialNetwork] = img.getAttribute('src') || ''; });
	const tiles = socialTiles(row?.social_links, logos);
	byData('social-list').innerHTML = tiles;
	showSec('social', !!tiles);
}

// ----- Reach: the view, and the taps on «اتصل», the map and the social tiles -----------------
let tracked: { entity: 'doctor' | 'center'; id: unknown } | null = null;
/**
 * Counts this profile as seen (once per browser session) and, from then on, every tap on a
 * number, on the map link or on a social account (the network's name only, never the address). Safe to call again when the profile is redrawn.
 */
export function trackEntity(entity: 'doctor' | 'center', id: unknown) {
	fireReach(entity, id, 'profile_viewed', true);
	const first = !tracked;
	tracked = { entity, id };
	if (!first) return;
	document.addEventListener('click', (e) => {
		const hit = (e.target as Element | null)?.closest?.('[data-call], [data-phones] a, [data-map-link], a[data-social]');
		if (!hit || !tracked) return;
		const network = hit.getAttribute('data-social');
		if (network) fireReach(tracked.entity, tracked.id, 'social_clicked', false, { network });
		else fireReach(tracked.entity, tracked.id, hit.matches('[data-map-link]') ? 'directions_opened' : 'phone_clicked');
	});
}

// ----- What the generator wrote into the page (scripts/entity-pages.ts) ----------------------
/**
 * The row(s) a pre-rendered profile page carries, or null on the plain shell. With them
 * the page draws at once, without waiting for the profile request.
 */
export function embeddedEntity<T = any>(): T | null {
	const el = document.getElementById('entity-data');
	if (!el) return null;
	try { return JSON.parse(el.textContent || '') as T; } catch { return null; }
}

/**
 * The page's own title, description and address, for a crawler that runs scripts on the
 * plain shell (a profile newer than the last generation). A pre-rendered page already
 * carries them and is left alone.
 */
export function setHead(o: { title: string; description?: string; path: string }) {
	document.title = o.title;
	if (document.getElementById('entity-data')) return;
	const url = 'https://docsera.app' + o.path;
	const meta = (sel: string, make: () => HTMLElement) => document.head.querySelector<HTMLElement>(sel) || document.head.appendChild(make());
	const named = (attr: string, key: string) => meta(`meta[${attr}="${key}"]`, () => { const m = document.createElement('meta'); m.setAttribute(attr, key); return m; });
	(meta('link[rel="canonical"]', () => { const l = document.createElement('link'); l.setAttribute('rel', 'canonical'); return l; }) as HTMLLinkElement).href = url;
	named('property', 'og:url').setAttribute('content', url);
	named('property', 'og:title').setAttribute('content', o.title);
	named('name', 'twitter:title').setAttribute('content', o.title);
	if (o.description) ['name|description', 'property|og:description', 'name|twitter:description'].forEach((k) => {
		const [attr, key] = k.split('|');
		named(attr, key).setAttribute('content', o.description!);
	});
}

/**
 * True when `fresh` says nothing new about the columns `drawn` was drawn from. `also` names
 * columns to compare even when `drawn` never had them (a page written before the column
 * existed). `social_links` counts as changed only when the row it draws changes.
 */
export function sameRow(drawn: any, fresh: any, also: string[] = []): boolean {
	return !!drawn && !!fresh && [...Object.keys(drawn), ...also].every((k) => k === 'social_links'
		? sameSocialLinks(drawn[k], fresh[k])
		: k === 'name_latin' ? doctorLatinName(drawn) === doctorLatinName(fresh)
		: JSON.stringify(drawn[k] ?? null) === JSON.stringify(fresh[k] ?? null));
}

/** A profile that does not exist must not be indexed as a page of its own. */
export function markNotIndexable() {
	if (document.head.querySelector('meta[name="robots"]')) return;
	const m = document.createElement('meta');
	m.name = 'robots';
	m.content = 'noindex';
	document.head.appendChild(m);
}

// ----- The card: tilt, depth, sheen, and a turn to its QR ------
export function startCard() {
	const stage = byData('stage'), wrap = byData('cd-wrap'), card = byData('cd');
	const front = byData('cd-front'), back = byData('cd-back'), sheen = byData('cd-sheen');
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	let rx = still ? 0 : 15, ry = still ? 0 : -26, tx = 0, ty = 0, flip = 0, flipTo = 0, sx = 30, sy = 18, tsx = 30, tsy = 18;
	let lastInput = 0, inView = true, running = false, showing = true, qrDone = false;
	const drawQr = async () => {
		if (qrDone) return;
		qrDone = true;
		const { default: qrcode } = await import('qrcode-generator');
		const qr = qrcode(0, 'M');
		// The page's own address, without whatever query brought this visitor here.
		qr.addData(window.location.origin + window.location.pathname);
		qr.make();
		byData('cd-qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
	};
	const apply = () => {
		const a = ry + flip;
		card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${a.toFixed(2)}deg)`;
		const faceFront = Math.cos((a * Math.PI) / 180) >= 0;
		if (faceFront !== showing) {
			showing = faceFront;
			front.style.visibility = faceFront ? 'visible' : 'hidden';
			back.style.visibility = faceFront ? 'hidden' : 'visible';
		}
		sheen.style.setProperty('--sx', `${sx.toFixed(1)}%`);
		sheen.style.setProperty('--sy', `${sy.toFixed(1)}%`);
	};
	const tick = (t: number) => {
		if (!inView) { running = false; return; }
		if (performance.now() - lastInput > 1600 && !still) {
			tx = Math.cos(t / 3100) * 3.4;
			ty = Math.sin(t / 2300) * 8;
			tsx = 50 + ty * 3.4;
			tsy = 26 - tx * 4;
		}
		rx += (tx - rx) * 0.075;
		ry += (ty - ry) * 0.075;
		flip += (flipTo - flip) * 0.1;
		sx += (tsx - sx) * 0.1;
		sy += (tsy - sy) * 0.1;
		apply();
		requestAnimationFrame(tick);
	};
	const run = () => { if (!running && inView && !still) { running = true; requestAnimationFrame(tick); } };
	const aim = (x: number, y: number) => {
		const r = wrap.getBoundingClientRect();
		const nx = Math.max(-1, Math.min(1, (x - r.left - r.width / 2) / (r.width * 0.75)));
		const ny = Math.max(-1, Math.min(1, (y - r.top - r.height / 2) / (r.height * 0.75)));
		ty = nx * 17; tx = -ny * 12;
		tsx = 50 + nx * 46; tsy = 40 + ny * 46;
		stage.style.setProperty('--px', nx.toFixed(3));
		stage.style.setProperty('--py', ny.toFixed(3));
		lastInput = performance.now();
	};
	if (!still) {
		stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') aim(e.clientX, e.clientY); });
		wrap.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') aim(e.clientX, e.clientY); });
		wrap.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') aim(e.clientX, e.clientY); });
		new IntersectionObserver(([e]) => { inView = e.isIntersecting; run(); }).observe(stage);
	}
	document.querySelectorAll<HTMLElement>('[data-cd-flip]').forEach((b) => b.addEventListener('click', () => {
		drawQr();
		flipTo = flipTo === 0 ? 180 : 0;
		wrap.classList.toggle('is-flipped', flipTo !== 0);
		if (still) { flip = flipTo; apply(); }
	}));
	apply();
	run();
}

// Safe to call again when a section arrives later (a centre's team).
export function revealCards() {
	const cards = Array.from(document.querySelectorAll<HTMLElement>('.sc:not([hidden]):not([data-rv])'));
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) { cards.forEach((c) => c.classList.add('in')); return; }
	const io = new IntersectionObserver((es) => es.forEach((e) => {
		if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
	}), { rootMargin: '0px 0px -6% 0px' });
	cards.forEach((c, i) => { c.dataset.rv = '1'; c.style.setProperty('--d', `${(i % 2) * 90}ms`); io.observe(c); });
}

// ----- The booking steps rise as a sheet (a dialog on wide screens) -----
export function wireSheet() {
	const sheet = document.querySelector<HTMLElement>('[data-book-sheet]')!;
	const scrim = document.querySelector<HTMLElement>('[data-book-scrim]')!;
	const closeBtn = document.querySelector<HTMLElement>('[data-book-close]')!;
	let opener: HTMLElement | null = null;
	const setOpen = (on: boolean, focus = true) => {
		sheet.classList.toggle('open', on);
		scrim.classList.toggle('open', on);
		document.documentElement.classList.toggle('bk-lock', on);
		if (on) {
			sheet.setAttribute('role', 'dialog');
			sheet.setAttribute('aria-modal', 'true');
			sheet.setAttribute('aria-label', document.querySelector('[data-book-label]')?.textContent || 'احجز موعداً');
		} else {
			sheet.removeAttribute('role');
			sheet.removeAttribute('aria-modal');
			sheet.removeAttribute('aria-label');
		}
		if (focus) (on ? closeBtn : opener)?.focus();
	};
	document.querySelectorAll<HTMLElement>('[data-book-open]').forEach((b) => b.addEventListener('click', () => { opener = b; setOpen(true); }));
	closeBtn.addEventListener('click', () => setOpen(false));
	scrim.addEventListener('click', () => setOpen(false));
	document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.classList.contains('open')) setOpen(false); });
	// Back from the store, step 2 is the thing to press: bring it back.
	const back = () => {
		if (document.visibilityState === 'visible' && sheet.querySelector('[data-step-open].is-ready')) setOpen(true, false);
	};
	document.addEventListener('visibilitychange', back);
	back();
}
