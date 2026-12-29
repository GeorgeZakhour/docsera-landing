# DocSera Landing — Marketing Website

## Project Overview

Static marketing/landing page for DocSera. Built with Astro, served via Nginx in Docker. Arabic-first design with full RTL support.

## Tech Stack

- **Framework**: Astro 5.16.6 (static site generator)
- **Language**: TypeScript (strict)
- **Styling**: Scoped CSS in Astro components + global CSS variables in Layout
- **Deployment**: Docker (multi-stage: Node 22-Alpine build → Nginx-Alpine serve)
- **CI/CD**: GitHub Actions → builds and pushes to GHCR on push to `main`

## Project Structure

```
src/
├── components/       # Astro components (Navbar, Hero, Features, Footer, etc.)
│   ├── StoreBadges.astro  # the two official store badges — the only place they are drawn
│   ├── AppBar.astro       # "get the app" bar for Android / in-app browsers
│   └── EntityCta.astro    # install → open-in-app block shared by doctor + center pages
├── config/
│   ├── links.ts      # every store / APK / web-app / social URL, playUrl(), proWhatsAppUrl()
│   └── pro-join.ts   # the Pro request form's closed lists and copy
├── scripts/          # browser modules shared between pages (analytics, entity CTA, Pro request form)
├── layouts/
│   └── Layout.astro  # Main layout with global styles and CSS variables
└── pages/
    ├── index.astro   # Homepage
    ├── download.astro
    ├── doctor.astro  # single shell for every /doctor/<token> (nginx try_files)
    ├── center.astro  # single shell for every /center/<id>
    │                 # (+ one generated page per public profile: see «Search engines»)
    ├── pro/          # DocSera Pro page + /pro/join request form (own <html>, do not use Layout)
    ├── features.astro
    ├── about.astro
    └── help.astro
public/
├── .well-known/      # iOS + Android app-link association files
├── images/           # App screenshots, icons, SVGs
│   └── badges/       # official App Store / Google Play artwork, unmodified
└── shapes/           # Background SVG shapes
nginx/                # server config: single-shell routes, short links, APK aliases
```

## App links and store badges

The patient app is on the App Store and Google Play (since 2026-10-06).

- **Never write a store URL in a page.** Import it from `src/config/links.ts`.
- **Never draw a store badge.** Use `<StoreBadges />`. The SVGs in `public/images/badges/`
  are Apple's and Google's own artwork; both brands forbid redrawing, recolouring or
  resizing one badge smaller than the other.
- `Layout.astro` sets `<html data-os="ios|android|desktop">` before first paint. Use it
  (or `adaptive` on `StoreBadges`) instead of sniffing the user agent again.
- Google Play links carry an install referrer (`playUrl()`); the patient app reads it. The
  key names are a contract with the app — see DocSera `docs/launch/80-…`.
- `public/.well-known/apple-app-site-association` must name the App Store build's real
  app id (`<team>.<bundle>`). When the publishing account changes, this file changes.
- The doctor / center pages must stay usable when the profile request fails: buttons are
  wired from the URL alone, before the fetch. Do not gate them on the response again.
- Pages are previewed against the real image: `docker build -t docsera-landing-preview . &&
  docker run -p 127.0.0.1:8091:80 docsera-landing-preview` (the dev server cannot route
  `/doctor/<token>` and does not apply the nginx redirects).

## Search engines: profile pages, canonicals, sitemaps (2026-12)

Why: until 2026-12 every `/doctor/<token>` and `/center/<id>` answered with the same shell,
titled «DocSera — ملف الطبيب» and declaring the HOME page as its canonical, so no profile
could be indexed. `/pro` and `/pro/day` declared the home page too.

- **One page per public profile, written in the background.** `scripts/entity-pages.ts`
  (bundled to `build/entity-pages.mjs` by `npm run build`) reads `public_doctors`,
  `public_centers` and `public_center_doctors` as anon and writes
  `/_gen/doctor/<token>.html`, `/_gen/center/<id>.html` and `/_gen/sitemap-profiles.xml`:
  the shell with that profile's title, description, canonical, link-preview tags,
  schema.org data, its words in the HTML, and its row in `<script id="entity-data">`.
  It runs when the container starts and every 10 minutes (`nginx/40-entity-pages.sh`,
  `ENTITY_PAGES_EVERY` seconds), and once at image build as a snapshot. nginx serves the
  profile's file when it exists, else the shell (`try_files`). **No request waits on the
  API or on the generator**; a failed run leaves the files on disk as they are.
- **One reading of a row.** `src/scripts/site/profile-data.ts` (no DOM, no
  `import.meta.env`) is used by the browser (`profile-card.ts`, the two pages) and by the
  generator (`src/scripts/entity-pages.ts`). Change how a name, address, title or
  description is built THERE, never in a page or in the generator alone, or the page a
  crawler reads and the page a visitor sees drift apart.
- **The generator edits the built shells by pattern and is strict**: a `data-…` marker it
  fills that is renamed or removed in `doctor.astro` / `center.astro` fails
  `entity-pages --check`, which the Dockerfile runs, so the image does not build. Run
  `npm run build && node build/entity-pages.mjs --shell-root dist --check` after touching
  those pages.
- **What a page may carry of a row** is the allow-list at the top of
  `src/scripts/entity-pages.ts` (only columns the page draws). Phone numbers and e-mail
  are not drawn and are not listed; a test fails if they reach the HTML.
- **The pages' scripts** draw from the embedded row at once (`embeddedEntity`), then ask
  the API quietly: no skeleton, no «تعذّر التحميل» when that request fails. Their start
  code runs LAST (`start()` at the end of the script) because drawing uses constants
  declared further down.
- **Canonicals.** `Layout.astro` derives the canonical from `path`, else from the page's
  own address (never the home page by default), and names the address that answers: a
  folder page ends in `/` (`/download/`; `/download` redirects there). The two shells
  pass `canonical={false}`; on the bare shell the script sets it, and marks a profile that
  does not exist `noindex`. `public/sitemap.xml` (hand-kept) uses the same slashed
  addresses; `robots.txt` names both sitemaps. `public/llms.txt` describes DocSera for AI
  assistants: keep it to what the site itself says.
- A centre's team tiles are links to the doctors' own pages (`teamTile` in the generator
  and `renderTeam` in `center.astro` draw the same markup).
- Preview with the real server and no image build: `npm run build`, then
  `docker run -p 8097:80 -v "$PWD/dist":/usr/share/nginx/html -v "$PWD/nginx/default.conf":/etc/nginx/conf.d/default.conf:ro -v "$PWD/nginx/security-headers.conf":/etc/nginx/snippets/security-headers.conf:ro nginx:alpine`
  and `node build/entity-pages.mjs --shell-root dist --out dist/_gen` (reads the
  PRODUCTION public views, read-only).

### Reach from the site, the clinic's number, and listing pages (2026-12-28)

- **A profile page reports under the app's own event names**, keyed by the row's `id`:
  `doctor_profile_viewed` (once per browser session), `doctor_phone_clicked`,
  `doctor_directions_opened`, and the `center_*` family (`fireReach` in `src/scripts/reach.ts`).
  Every reach figure (the nightly rollup, `rpc_get_my_reach`, Admin's reach tab) already
  counts those names, so there is no database or app change behind this — and none may be
  needed for it: never rename them, never send them without a UUID id (`eventFor` returns
  null; a reader casts the id). `source` is the `?s=` tag or `web`; `ref` is the class of the
  referrer (`google`, `bing`, `instagram`, `ai`, …), never an address. The older
  `*_qr_scanned` beacon is unchanged.
- **Robots are never counted**: `fireBeacon` returns for `isRobot(...)`
  (`src/scripts/site/visit.ts` — crawler names, link previews, monitors, `navigator.webdriver`).
  A new crawler that runs scripts is added to that list, with a test.
- **«رقم العيادة»**: the page shows the numbers the clinic published for patients —
  `contact_mobile` + `contact_phones` (doctor), `mobile_number` + `phones` (centre), the app's
  contact card columns — as text, `tel:` links and `telephone` in JSON-LD
  (`contactNumbers` in `profile-data.ts`). Never `phone_number` (the sign-in number), never an
  e-mail; a test fails if either reaches a page.
- **Social accounts (2026-12-28, DocSera doc 198):** the doctor and centre pages draw the row
  «حسابات التواصل الاجتماعي» from `social_links` on `public_doctors` / `public_centers` — one
  tile per account, the network's OFFICIAL logo as an `<img>` of the files in
  `src/assets/social/` (byte copies of DocSera `assets/icons/social/`; source and licence in
  that folder's `SOURCES.md` — never recolour, redraw or inline one, never a generic icon),
  `target="_blank" rel="noopener nofollow"`, never `sameAs` in JSON-LD. The server stores
  canonical addresses only (`fn_social_links_clean`); `isSafeSocialUrl` in
  `src/scripts/site/social-links.ts` is the second check on the reading side — https, the
  network's own host, nothing else becomes an `href`. `socialTiles` is the ONE renderer for
  the generator and the browser. A tap sends `doctor_social_clicked` / `center_social_clicked`
  with the network NAME only. With no accounts, or before the column exists, no card is drawn.
- **Listing pages** (`/doctors/<specialty>/<city>/<neighbourhood>/`, plus `دكتورة` and
  `الجمعة` under a city, the specialty's own page and the hub `/doctors/`): which exist and
  what they say is `src/scripts/site/listing-data.ts`; the shell is `src/pages/doctors.astro`;
  the generator writes them into `/_gen/doctors/…/index.html` and removes the ones no doctor
  supports any more. Rules that are tested: a page exists only for a specialty and a place a
  public doctor really has; no page counts doctors or says «أفضل»; an address segment is
  letters, digits and `-` only; a doctor's own page links to no listing (the way up is in his
  breadcrumb data only — his page stays his). nginx answers 404 for an address with no page.
- **Prices and questions on a profile** (`priceItems`, `faqItems` in `profile-data.ts`): «أسعار
  الخدمات» from `pricing` and «أسئلة شائعة» from `faqs`, word for word as the clinic wrote them, in
  the page and in its schema.org data (`makesOffer` only for a plain number in a named currency;
  the questions as `hasPart` of the `ProfilePage`).
- **Service pages** (`/doctors/خدمات/<service>/<city>/`, the service's country page, the hub
  `/doctors/خدمات/`): `src/scripts/site/service-catalog.ts` reads a clinic's own wording — its
  services and its price lines — as one of the services people search for by name. A wording that
  matches nothing there gets no page: add a line to the catalogue, with a test. A dental service is
  read only from a dentist's words or from words that say teeth.
- **Questions pages** (`/doctors/<specialty>/اسئلة/`): the answers doctors wrote in their profiles,
  each under its author's name, with the line that an answer is its author's view. DocSera writes
  no answer of its own.
- **When a page is NOT made** (tested; these keep the set from becoming doorway pages): a service
  page needs two clinics; a questions page needs three real answers (40 characters) from two
  doctors; «دكتورة …» and «… يوم الجمعة» only when they narrow the city's list; a country page only
  when it lists more than any one city's page. Never loosen one of these to «get more pages».
- A card opened from a listing reports `search_result_clicked` (the app's name) with the doctor's id.
- **IndexNow** (`src/scripts/site/announce.ts`, `public/<key>.txt`): the container's ten-minute
  loop runs the generator with `--announce`, which tells Bing, Yandex and the engines that share
  their list the address of every page that is new or changed in that run. Never on the first run
  of a container, never from a build or a test. The key is public by design; the file in `public/`
  and the constant change together (a test and `verify.yml` hold them equal). Google does not take
  part: it reads the sitemaps.

### The doctor's name as patients write it (2026-12-29)

A doctor's page shows the name he registered («د. أحمد سرّي العالول»: short title, father's name). Patients search «الطبيب أحمد العالول» / «الدكتور أحمد العالول». The founder found that the first form did not return the page while the second did: «الطبيب» never stood next to the name. `src/scripts/site/spoken-name.ts` is the one place for these forms:

- `doctorIntro(d)` — two plain sentences at the end of the details (`<p class="intro" data-intro>`, written by the generator only): «الدكتور أحمد العالول، طبيب أسنان في دمشق. في هذه الصفحة عيادة الطبيب أحمد العالول: رقمها، عنوانها، …». It lists only what the page really has.
- `doctorSpokenNames(d)` — the same forms in the JSON-LD `alternateName` (after the Latin name, which stays first).
- «الدكتور» / «الطبيب» only for a physician title AND a stated gender. A specialist whose title is not «د.» is never called a doctor; a row without a gender gets no gendered word. Never add a form the row does not support, never a hidden block of name variants (keyword stuffing): one readable sentence.
- The `<title>` and the meta description are unchanged by this.

## Pro request form (`/pro/join`)

The two main buttons on `/pro` open a three-step form instead of WhatsApp. A sent request
lands in a founder-only inbox in DocSera-Admin. Design and contracts: DocSera-Pro
`docs/superpowers/specs/2026-10-11-pro-join-requests-design.md` and
`docs/superpowers/plans/2026-10-11-pro-join-requests.md`.

- **Files**: `src/pages/pro/join.astro` (markup, styles) · `src/scripts/pro-join.ts` (the
  send path and the page controller) · `src/scripts/pro-join-validate.ts` (field rules,
  pure) · `src/config/pro-join.ts` (lists, copy).
- **The server is one endpoint**: `POST {SUPABASE_URL}/functions/v1/pro_join_request` with
  the anon key — an edge function in DocSera-Pro. Every outcome is HTTP 200:
  - `{action:"open"}` → `{open:true, token}` or `{open:false}`
  - `{action:"submit", token, hp, source, cta, form}` → `{status}`: `accepted` (+ `code`) ·
    `invalid` (+ `fields`) · `retry` · `busy` · `closed`
- **Closed means WhatsApp only.** On page load, an answer that is not 200, or `open:false`,
  replaces the form with a WhatsApp panel. That is what makes it safe to deploy this site
  before the server, or with the flag `pro_join_form_enabled` off. A request that could
  not be made at all (offline, timeout) keeps the form; the token is asked for on send.
- **Tokens.** The server answers `retry` for a token younger than 4 s or older than 2 h.
  The page never sends one younger than 4 s; on `retry` it fetches a new one, waits, and
  resends once. Do not shorten that wait.
- **The field rules exist three times and change together**: `pro-join-validate.ts` here,
  `supabase/functions/pro_join_request/validate.ts` in DocSera-Pro, and the CHECK
  constraints on `pro_join_requests` (the DocSera-Pro migration). Role keys,
  the 14 governorates (spelling included), scheduling keys and interest keys in
  `src/config/pro-join.ts` are part of the rule. The specialty list is not: the request
  stores the label as text. This copy is the strict one on purpose — whatever it lets
  through, the other two accept.
- **Two numbers, two rules** (founder, 2026-10-11): the mobile is a Syrian mobile; the
  WhatsApp number is a Syrian mobile **or any number written with its country code**
  (`+49…`, `0049…`) — a doctor's WhatsApp is often on a number from abroad. Never make
  the WhatsApp field Syrian-only again. The mobile, WhatsApp and doctors-count fields
  rewrite Arabic-keyboard digits to Latin as they are typed (`latinDigits`, one
  character to one, so the caret does not move); the count is a text input because a
  number input silently drops «١٢».
- **Honeypot**: the hidden input `name="reference"`, sent as `hp`. A filled honeypot is
  answered `accepted` and dropped by the server, so never give it a name a browser
  autofills (website, email, company, address).
- **Tests**: `npm test` — `node:test` on the `.ts` files directly (Node 22.18+), no
  dependency. That is why these modules import each other with the `.ts` extension, and
  why `pro-join.ts` must not import `reach.ts` (it reads `import.meta.env` when loaded);
  the page hands it the endpoint, the key and `fireBeacon`.
- **Trying it locally**: the dev server and a plain build talk to the PRODUCTION API — a
  local submit is a real request in the founder's inbox. Build against staging:
  `PUBLIC_SUPABASE_URL=https://api-staging.docsera.app npm run build && npm run preview`.
- **Copy**: never state a trial length, here or on `/pro`. Arabic uses «».
- The Pro WhatsApp number is `PRO_WHATSAPP_NUMBER` in `links.ts`; build links with
  `proWhatsAppUrl(text)`.
- Funnel beacons through `fireBeacon`, category `acquisition`, never any personal data:
  `pro_join_opened`, `pro_join_step`, `pro_join_submitted`, `pro_join_whatsapp`.

## Careers page (`/careers`)

The hiring page: the posting, then a three-step application form with a CV upload. A
sent application lands in the «طلبات التوظيف» inbox in DocSera-Admin. Sibling of the Pro
request form — every rule above carries over (three copies of the field rules, tokens
≥ 4 s, honeypot name rules, `node:test` on `.ts` imports, never import `reach.ts` from a
tested module, «», no trial length). Design and contract: DocSera-Pro
`docs/superpowers/specs/2026-11-07-hiring-applications-design.md` (§2c = the founder's
rulings, §5 = this page) and `docs/superpowers/plans/2026-11-07-hiring-applications.md` (§C0).

- **Files**: `src/pages/careers.astro` (markup, styles — ported from the mockup
  `docs/careers/careers_page.html`) · `src/scripts/careers.ts` (send path + page
  controller) · `src/scripts/careers-validate.ts` (field rules, pure) ·
  `src/config/careers.ts` (closed lists, copy). The phone helpers are the Pro form's,
  imported; so are `askOpen` and the token rules.
- **The server is one endpoint**: `POST {SUPABASE_URL}/functions/v1/job_application` with
  the anon key (DocSera-Pro). `{action:"open"}` (JSON) → `{open, token}`; the submit is
  ONE `multipart/form-data` request through `XMLHttpRequest` (fetch has no upload
  progress) with parts `token`, `hp`, `source`, `form` (JSON string), `cv`, `extra` (0–2)
  → `{status}`: `accepted` (+ `code`) · `invalid` (+ `fields`, incl. `cv` / `extra` /
  `files_total` / `form`) · `retry` · `busy` · `closed` · `too_large`.
- **Closed means the closed panel**, not WhatsApp: `open:false`, a non-200, or `closed`
  replaces the form with «أُغلق باب التقديم حالياً». Flag `hiring_form_enabled` ships off.
  **Busy is not closed**: `{open:false, reason:"busy"}` (this network's hourly cap on
  opening — one carrier NAT address is many phones) shows «الخدمة مشغولة الآن» with
  «أعد المحاولة», which asks `open` again; the form comes back only when it opens.
  `askOpenCareers` in `careers.ts` reads that answer — the Pro form's `askOpen` is not
  touched.
- **The field set is round 2's (founder, 2026-11-07 evening — spec §2d)**: `full_name`,
  `phone`, `whatsapp`, `email` · `degree_level` (`high_school` · `institute` · `student` ·
  `university` — one «شهادة جامعية», never bachelor / master), `degree_field`
  (`dentistry` · `pharmacy` · `medicine` · `biomedical_engineering` · `business_marketing` ·
  `economics` · `other` + `degree_field_other`; the medical field is an ADVANTAGE, not a
  condition — say so, never «يفضَّل» alone), `university`, `sales_experience`,
  `medical_sector` (OPTIONAL: `true` / `false` / `null`), `medical_sector_detail`,
  `last_employer` · `areas` (1–4 of `mazzeh` · `rawda_malki_abu_rummaneh` · `city_center` ·
  `other`) + `areas_other` (2–80, required with `other`, placeholder «مثلاً: جرمانا»),
  `start_availability`, `message`. **Gone, do not re-add**: residence, military status,
  the achievement, transport, LinkedIn, expected salary. The areas live in the FORM only —
  no «الشواغر» strip in the hero, no «المناطق» section.
- **One paragraph keeps its line breaks**: `message` goes through `paragraph()` in
  `careers-validate.ts` (controls and bidi marks stripped, 3+ newlines folded to 2,
  trimmed) — never `flattenLines`. Every other text field is one line.
- **Files**: each ≤ 16 MB and all together ≤ 16 MB, CV required, ≤ 2 extras; the page
  checks the name's extension and the sizes on choice (refused on the spot with the
  reason), the server checks the bytes. Files never enter the draft (`ds_careers_draft`
  holds the typed answers only) and are re-chosen after a reload.
- **Timeouts**: 240 s overall; **45 s without an upload-progress event** aborts while
  bytes are still going up — a dead line shows as a stall long before the overall limit.
  Once `loaded === total` the stall clock stops and ONE **120 s** «awaiting answer» timer
  takes its place (the server's work starts only when the whole body is in). Do not
  shorten any of the three.
- **The rulings** (founder, 2026-11-07): title «مندوب/ة مبيعات» everywhere; NO
  expected-salary field; one plain privacy sentence,
  no link; WhatsApp («أو أرسل سيرتك الذاتية على واتساب») only when
  `CAREERS_WHATSAPP_NUMBER` in `links.ts` is set — empty = the option is not drawn
  anywhere; he supplies the number, then a landing deploy is all it takes.
- **Astro scopes a page's `<style>`**: anything the script creates at runtime (the file
  rows) is styled from the `is:global` block, or it renders bare.
- **Live screenshots**: `docs/careers/live_shots.mjs` drives the preview build through
  headless Chromium's DevTools port (`--block-open` keeps the form up whatever staging
  answers; `submit` sends a real application — never against production). The OG image
  is the page's own hero: `python3 docs/careers/build.py og`.
- Beacons through `fireBeacon`, category `acquisition`, never any personal data:
  `careers_opened`, `careers_step` (2, 3), `careers_submitted`, `careers_closed_seen`,
  `careers_whatsapp`.

## Design System

### CSS Variables
```css
--c-main: #009092       /* Primary teal — same as DocSera apps */
--c-main-dark, --c-main-light
--c-orange, --c-sand
--c-text, --c-text-muted, --c-white
--font-ar               /* Cairo (Arabic) */
--font-en               /* Montserrat (English) */
```

### Fonts
- **Arabic**: Cairo (400, 600, 700, 800)
- **English**: Montserrat (400, 500, 600, 700)
- Same font families as DocSera and DocSera-Pro apps

### Layout
- `dir="rtl"` — Arabic-first, right-to-left
- Mobile-first responsive with `clamp()` fluid typography
- Desktop: 16px base, Mobile (≤768px): 14px base

### Visual Effects
- Glassmorphism (backdrop-filter blur)
- Scroll-triggered animations
- Custom keyframe animations (float, fade-up)
- Responsive carousel

## Commands

```bash
npm run dev       # Development server
npm run build     # Build to ./dist/
npm run preview   # Preview production build
npm test          # Unit tests for the Pro request form (node:test, Node 22.18+)
```

## Deployment

- Dockerfile: multi-stage build → Nginx serves static files on port 80
- GitHub Actions (`.github/workflows/docker.yml`): builds Docker image, pushes to `ghcr.io/{owner}/docsera-landing:latest` on push to `main`
- A push to `main` does NOT change the live site: it only replaces the `latest` image. The site changes when the
  landing app is redeployed in Coolify, and only on the founder's «انشر الآن».
- Every other branch runs `.github/workflows/verify.yml`: tests, the real image build, then the image is started
  and asked for pages (a profile page with its own canonical included). Push a branch and wait for it to go
  green before merging into `main` — the image is never built on a laptop.

## Important Notes

- Two dependencies (Astro, qrcode-generator) — keep it lightweight
- All styling is scoped CSS or global CSS variables — no CSS framework
- Brand colors and fonts must stay consistent with DocSera apps (`#009092` teal, Cairo/Montserrat)
- WebP-optimized images in `public/images/`

## Guide videos sent to doctors: `/v/` (2026-12-29, DocSera-Pro doc 202)

- `/v/<code>-<token>` (`src/pages/v/index.astro`): one guide video, opened at the second that answers the doctor. A rep makes the link in
  DocSera-Admin («الأكاديمية»); the page asks `rpc_academy_open`, which gives a video only against a link that was made. `scripts/entity-pages.ts`
  writes `/_gen/v/<code>.html` for the link's card (title, picture) from `rpc_academy_cards`; a YouTube id is never in either.
- The same address opens a whole LIST (a topic, or «كل الفيديوهات», code `AllPro`) when the answer has `videos`: one player, the films beside it
  (under it on a phone, where the film stays in sight), under their topics when they carry `g`. What the doctor watched is kept on his phone only
  (`localStorage` `v:<token>`, by the films' numbers, since a list may grow); the next film starts by itself; a film that does not open is passed over.
  The rules are in `src/scripts/site/academy.ts` with their tests. Nothing is loaded from YouTube before the first tap.
- `/v/player/` (`src/pages/v/player.astro`): the YouTube player DocSera's own apps open inside themselves, moved with `window.acad(…)`. It is a
  contract with shipped apps: add commands and answers, never rename or remove one. Never draw anything over the video (YouTube's terms).
- Both are `noindex` by header (nginx); `/v/player/` may be framed only by `*.docsera.app`.
- YouTube shows its automatic captions by default, over the text the films already carry: both pages switch the track off with
  `setOption('captions', 'track', {})` in `onApiChange`. `cc_load_policy` does not do it. Keep it when touching either player.
