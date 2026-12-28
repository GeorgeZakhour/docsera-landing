// Anonymous landing analytics, shared by every page that reports anything.
//
// Counts page opens and store-button taps even when the visitor never
// installs the app. Fire-and-forget: a failure here must never affect the
// page. anonymous_id is a device-scoped random UUID — no fingerprinting,
// no PII.

// The anon Supabase credentials live in config/supabase-public.ts (a module Node can
// load too — the profile-page generator reads them there).
import { DEFAULT_SUPABASE_URL, SUPABASE_ANON_KEY } from '../config/supabase-public.ts';
import { eventFor, isRobot, referrerClass, viewSource } from './site/visit.ts';

export { SUPABASE_ANON_KEY };
export const SUPABASE_URL: string =
	import.meta.env.PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;

/** Where the visitor came from: the validated `?s=` tag, or 'direct'. */
export function attributionSource(): string {
	const s = new URLSearchParams(window.location.search).get('s') || '';
	return /^[a-z_]{1,24}$/.test(s) ? s : 'direct';
}

function anonymousId(): string {
	try {
		let id = localStorage.getItem('ds_aid');
		if (!id) {
			id = crypto.randomUUID();
			localStorage.setItem('ds_aid', id);
		}
		return id;
	} catch {
		return crypto.randomUUID(); // storage blocked → still count, less dedup
	}
}

/**
 * Send one event. `dedupeKey` limits it to once per browser session (the
 * HTTP cache never suppresses this script, so we dedupe ourselves); pass
 * null for events that should count every time, such as a button tap.
 */
export function fireBeacon(
	eventName: string,
	category: string,
	dedupeKey: string | null,
	properties: Record<string, string>,
): void {
	// The local dev server talks to the production API — never let a
	// developer's page loads land in the real numbers.
	if (import.meta.env.DEV) return;
	// Same for a built preview served from a laptop or a test host: only the
	// live domain reports (a 2026-11-22 local preview sent one event before this).
	if (!/(^|\.)docsera\.app$/.test(window.location.hostname)) return;
	// A crawler that runs scripts, a link preview or a monitor is not a visitor.
	if (isRobot(navigator.userAgent, (navigator as any).webdriver === true)) return;
	if (dedupeKey) {
		try {
			if (sessionStorage.getItem(dedupeKey)) return;
			sessionStorage.setItem(dedupeKey, '1');
		} catch { /* storage blocked → fire anyway */ }
	}
	try {
		fetch(SUPABASE_URL + '/rest/v1/rpc/rpc_track_events_batch', {
			method: 'POST',
			headers: {
				apikey: SUPABASE_ANON_KEY,
				Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
				'Content-Type': 'application/json',
			},
			keepalive: true,
			body: JSON.stringify({
				p_events: [{
					event_name: eventName,
					category: category,
					occurred_at: new Date().toISOString(),
					anonymous_id: anonymousId(),
					platform: 'web_landing',
					properties: properties,
				}],
			}),
		}).catch(() => {});
	} catch { /* never break the page */ }
}

/**
 * Report taps on the store badges inside `root`. keepalive lets the request
 * finish while the browser is already leaving for the store.
 */
export function trackStoreTaps(root: ParentNode, surface: string): void {
	root.querySelectorAll<HTMLAnchorElement>('a[data-store]').forEach((a) => {
		a.addEventListener('click', () => {
			fireBeacon('store_link_clicked', 'acquisition', null, {
				store: a.dataset.store || '',
				surface: surface,
				source: attributionSource(),
			});
		});
	});
}

/** What every reach event of a profile page carries: the source, the referrer's class, the surface. */
export function visitProps(): Record<string, string> {
	return {
		source: viewSource(window.location.search),
		ref: referrerClass(document.referrer, 'docsera.app'),
		surface: 'landing',
	};
}

/**
 * One reach event of a doctor or a centre, under the app's own event names and id key, so
 * every figure that counts the app's events counts the site's. `once` limits it to one per
 * browser session (a view); a tap counts every time.
 */
export function fireReach(entity: 'doctor' | 'center', id: unknown, what: 'profile_viewed' | 'phone_clicked' | 'directions_opened' | 'social_clicked', once = false, extra: Record<string, string> = {}): void {
	const ev = eventFor(entity + '_' + what, entity === 'doctor' ? 'doctor_id' : 'center_id', id, { ...visitProps(), ...extra });
	if (!ev) return;
	fireBeacon(ev.name, 'reach', once ? 'ds_' + what + '_' + entity + '_' + id : null, ev.properties);
}
