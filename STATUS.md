# NewFind — Current State

Last reviewed: 2026-12-18

## Frontend release

The European-launch frontend baseline is 700adc527efe4280327e6b9fe25b8a89e8f928f5, assigned to www.newfind.events. It retains Gautham's design, same-origin backend routing and the privacy and terms pages. Bank name and account number are optional at organiser registration.

Session-recovery release 0c66a7af993adad6c4c2f6054847226043d903cd is live on www.newfind.events (Vercel DwSxoGsxYVP8HKQZifFdWLqaLLtH, Ready). A live browser confirmed that the previously failing dashboard redirects its expired session to sign-in and displays a clear explanation. Bank fields are labelled optional. Backend containers and database schemas are unchanged.

Cancelling an event puts it in the organiser console’s Archived tab. Public discovery and share previews omit it. An attendee following an existing link sees a cancellation notice. Existing ticket and cancellation history is retained.

Explore and “Browse all” default to all upcoming dates for the selected city. Date chips and explicit shared date ranges remain available; opening the page does not apply “This week”. The header and Explore city pickers share the displayed city and selection handler; explicit selections are saved for the homepage.

Search-engine foundations are on branch claude/project-thread-vm1s7o and not yet deployed: /robots.txt, /sitemap.xml (public pages plus upcoming published events, hourly), schema.org Event JSON-LD and canonicals on event pages, WebSite/Organization JSON-LD, noindex on signed-in pages, and Search Console/Bing verification via env vars.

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
