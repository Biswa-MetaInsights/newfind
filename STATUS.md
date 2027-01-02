# NewFind — Current State

Last reviewed: 2027-01-02

## Frontend release

Category controls and backend fixes are deployed (frontend 1cf7a8b71ffc017106ef775922a74900dff9b7c5; backend 376be5f8508f6103d97e17f35ea95df045e13f01, released 2027-01-02). Explore and organiser forms share one category list, including Music and Travel; homepage requests and View all retain the selected category. CI passed type-check, 131 frontend tests and build. The guarded backend release passed database backup/isolated restore, startup checks and all five API health checks; existing application start times were unchanged. Rollback manifest: /opt/newfind/.releases/20270102T153510Z. Catalogue refresh imported 1,430 listings with zero failures/source errors and enabled the twice-daily timer. Live API checks now return FOSS Meetup Delhi and MangaloreFOSS 2.0 under Technology (one event within 100 km of each city); this is limited India technology coverage, not nationwide music/travel inventory. Music search now returns imported listings rather than zero. Venue mapping now exposes provider venue names as location.name (34 regression tests and 7 subtests passed). Signed-out desktop browser verification passed for both Indian detail pages and the Delhi Technology card: correct titles, dates, Technology categories, real venues (Essentia, Sec 62 Noida and NIT Karnataka, Surathkal), source attribution and provider links.

Online discovery displays the effective Online format for the Online location, including its URL and active chip. Choosing All/In-Person or clearing it restores the last physical search location. Cards and event details label Hybrid attendance explicitly; physical venues remain visible for genuine hybrid events. OpenAgenda UID 69033673 is source-confirmed Mixed attendance with an online viewing URL.

General branding uses location-neutral discovery text in the homepage heading, default metadata, app manifest, Explore, city directory and About copy. Specific city pages and the selected results location retain their actual place names.

Organiser signup deployed and Google return to company setup verified: `/auth/organizer` opens the shared Google or email signup in organiser mode and continues to existing company onboarding. `/auth` keeps the attendee flow. Organiser navigation includes “Become an organiser”. This changes navigation only; profile submission and publishing approval remain enforced by the backend.

The European-launch frontend baseline is 700adc527efe4280327e6b9fe25b8a89e8f928f5, assigned to www.newfind.events. It retains Gautham's design, same-origin backend routing and the privacy and terms pages. Bank name and account number are optional at organiser registration.

Session-recovery release 0c66a7af993adad6c4c2f6054847226043d903cd is live on www.newfind.events (Vercel DwSxoGsxYVP8HKQZifFdWLqaLLtH, Ready). A live browser confirmed that the previously failing dashboard redirects its expired session to sign-in and displays a clear explanation. Bank fields are labelled optional. Backend containers and database schemas are unchanged.

Cancelling an event puts it in the organiser console’s Archived tab. Public discovery and share previews omit it. An attendee following an existing link sees a cancellation notice. Existing ticket and cancellation history is retained.

Explore and “Browse all” default to all upcoming dates for the selected city. Date chips and explicit shared date ranges remain available; opening the page does not apply “This week”. The header and Explore city pickers share the displayed city and selection handler; explicit selections are saved for the homepage. A city search covers 100 km by default (`DISCOVERY_RADIUS_KM`), nearest first, with a one-tap wider search on Explore and on an empty home city row; a link that carries its own `radius` keeps it. Cards show the city and country beside the venue.

The website's own text is available in English, French and Dutch from the selector at the top right, beside the location; the choice is saved in the browser. **Still English:** event titles and descriptions, the admin console, terms and privacy, copy typed in `/admin/content`, share images, and browser titles and search metadata. The server HTML is always English and switches on load. A fluent French and Dutch reader has not yet checked the wording.

## Security hardening and admin console (web) — 2026-12-21

**Website half live (2026-12-21); backend not yet released.** Ported from the backend branch (`deployment/hetzner-backend`, PRs #47–#49) so the live frontend gets it: `/admin` console (organiser approval, archive-style event/account delete and restore, account suspension, site content for the announcement banner, featured events, footer tagline/social links and `/about` + `/help` copy, audit log; navbar "Admin Console" only for role `admin`), publish blocked with a clear message for unverified organisers, security headers (framing, nosniff, referrer, permissions; no script-src CSP yet), skip link, sign-in hides unconfigured social providers, generic sign-in failure message, `/community/search` title fix, `/robots.txt` and `/sitemap.xml` (origin from `siteOrigin()`, which is always `https://www.newfind.events` on Vercel production; `NEXT_PUBLIC_SITE_URL` only applies elsewhere). The homepage hero slot is not offered (this homepage has no editable hero). Needs the matching backend release; until then the new admin pages and content slots fall back to defaults. Footer social icons stay hidden until a URL is set in `/admin/content`.

## Search and marketing foundations (web)

Home, `/explore` and `/event/[id]` send their listings in the HTML (regenerated every 30 minutes; events every 5). City pages: `/events`, `/events/<city>`, `/events/<city>/<filter>`, `/events/<city>/feed.xml` for ten cities, plus `/fr/bruxelles` and `/nl/brussel`. A city page with under 5 upcoming events, or a filter with under 3, is served `noindex` and left out of the sitemap; it joins by itself when the catalogue grows. City pages are generated on their first visit and the sitemap on request, not during the build, which would exceed the API's rate limit and publish them empty. Brussels has few listings, so its weekend and category pages are mostly in that state.

**Off until configured** (`HANDOVER.md` → *Search engines and marketing*): Search Console and Bing verification, Vercel Web Analytics, the weekly-email link, and NewFind's social profiles (`lib/social.ts`, empty because none is confirmed yet).

**Prices of imported listings** use published admission metadata from the API, with a fallback for older listings' conditions text (`lib/source-price.ts`). Cards and details show free admission, an amount, a range, a starting price, or "Price not listed". Free/price/currency filtering and price ordering run on the backend before pagination. Native ticket amounts remain separate and unchanged. The public OpenAgenda export does not include v2 structured ticket offers; many listings provide no usable price. Searches retain a 100 km default and can widen to 250 km.

## Site-wide AI website guide — release candidate

“Ask NewFind” is mounted once in the root layout for every page, including home and signed-out pages. It guides visitors to reviewed NewFind routes for discovery, booking, tickets, organiser tools, private messages, account support and policies. Unrelated questions receive an explicit apology and refusal. AI selects only a catalogue intent; generated prose, HTML and URLs are discarded. The guide never reads private conversations or account data and cannot perform actions. French and Dutch website translations cover its controls and reviewed replies.

The Node route uses Vercel workload identity with AI Gateway and a catalog-verified small model; no browser key is included. Each model call first reserves durable admission on the existing backend: six per visitor per minute, twenty per hour and five hundred in total per UTC day. Only a rotating daily visitor hash and expiring counters are stored, never questions. If admission or generation fails, reviewed navigation remains available. Production activation and browser verification are pending.

## Private organiser–attendee chat — deployed 2026-12-27

The shared event room is replaced by one conversation per event and attendee. Only that attendee and the event organiser can list, read, send or mark messages read; another ticket holder and administrators receive no access. New private tables leave historical shared messages untouched and unavailable through the retired endpoints (410). The AI event assistant is removed from the event page and its backend route is removed; no OpenAI key is required.

The event page offers “Message organiser privately”; organisers can choose “Message privately” beside an attendee. Inbox entries identify the other person and the event, messages persist, retries do not duplicate sends, and unread cursors track only messages actually received by the client. Two-way API journeys with distinct accounts, a separate attendee isolation check and backend restart persistence passed. Deployed on 2026-12-27: backend implementation `26a7c590a609e4a24311e1876b833c0ce0e5df48`; frontend implementation `48214c590155a24100bed971393a7915e4e5bd5f`, Vercel production `dpl_9N3kPPhCaeiRpy5uvDaUDP958Yja` at https://www.newfind.events. The guarded backend release passed startup and health checks with other application start times unchanged; rollback manifest: `/opt/newfind/.releases/20261227T151025Z`. All 119 backend tests and 9 subtests passed (one optional test skipped); frontend type-check and focused chat lint passed. Public browser checks confirmed the new private-message wording and removal of the AI widget. Three disposable production QA accounts were registered, but no QA event, ticket or chat message was created: automatic approval review blocked verifying the disposable organiser. Complete live two-way messaging and authenticated browser verification remain pending explicit approval for that temporary QA permission. This entry supersedes older shared-room and AI-assistant readiness statements below.

## Verification

61 automated tests passed across the session client/store, event registration rules and isolated gateway/service journeys. One optional backup test was skipped. The TypeScript check, production build and focused lint passed; one existing Navbar warning remains. The shipping TypeScript booking client passed booking/retry/restart/account-isolation checks against isolated services. Live read-only checks passed for discovery and the public application pages.

Detailed coverage and limitations are in Eventmind_files/NEWFIND_QA_20261127.md. Automated test results do not constitute a full live-production or real-device sign-off.

## Free European listings

The European-launch frontend is live with European city presets, Brussels as the
default, and original-source links for OpenAgenda and City of Helsinki listings.
Explicit saved city choices are retained. The event-service release at 012ccf0 passed
protected backup, isolated restore, startup and health checks without restarting
unrelated applications. The one-time import saved 394 upcoming listings across 14
European countries, from 25 December 2026 onward, with zero import failures and no
paid API activation. Public cards, local times, attribution and original-provider
navigation were checked in the browser. The public count was confirmed as 394 on
9 December 2026. Coverage is uneven; Luxembourg currently has no confirmed listings
from these feeds.

Follow-up duplicate protection is committed and 18 backend tests passed; it is not
deployed. Its guarded release stopped at an isolated backup restore check before
replacing the API. Diagnosis and the duplicate-cleanup import need Hetzner access;
the console signed out and the secure sign-in request was cancelled. The original
394-listing import remains live. Frontend validation passed TypeScript, production
build and 27 regression tests.

Automatic refresh is off. Automatic approval review rejected installing a persistent
twice-daily server timer because recurring work had not been explicitly authorised.
The owner approval question remains pending; a one-time import does not install it.

## Remaining work

Private chat is deployed; complete live event creation, booking and two-way chat verification awaits explicit permission to temporarily verify the disposable QA organiser, then cancel its test event and revoke verification. Three disposable QA accounts were registered; no QA tickets or messages were created. Authenticated browser, mobile touch, real-device and production concurrency checks remain open. Facebook sign-in and paid checkout are outside this release.

Communities remain parked for Phase 2. Gautham's UI and existing backend permission checks are preserved. Other hosted applications are unchanged.
