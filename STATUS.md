# NewFind — Current State

Last reviewed: 2026-12-18

## Frontend release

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

## Private organiser–attendee chat — release candidate

The shared event room is replaced by one conversation per event and attendee. Only that attendee and the event organiser can list, read, send or mark messages read; another ticket holder and administrators receive no access. New private tables leave historical shared messages untouched and unavailable through the retired endpoints (410). The AI event assistant is removed from the event page and its backend route is removed; no OpenAI key is required.

The event page offers “Message organiser privately”; organisers can choose “Message privately” beside an attendee. Inbox entries identify the other person and the event, messages persist, retries do not duplicate sends, and unread cursors track only messages actually received by the client. Two-way API journeys with distinct accounts, a separate attendee isolation check and backend restart persistence passed. Browser end-to-end verification and coordinated production deployment remain pending; this is not yet a live-release claim.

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

Live organiser registration, event creation and booking still need verification. The requested live organiser submission awaits approval of the exact contact/address details. No production test accounts, tickets or messages were created during this run. Mobile touch, real-device and production concurrency tests remain open. Facebook sign-in and paid checkout are outside the free catalogue release.

Communities remain parked for Phase 2. Gautham's UI and existing backend permission checks are preserved. Other hosted applications are unchanged.
