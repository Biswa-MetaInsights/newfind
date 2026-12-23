# NewFind — Current State

Last reviewed: 2026-12-23

## Frontend release

The European-launch frontend baseline is 700adc527efe4280327e6b9fe25b8a89e8f928f5, assigned to www.newfind.events. It retains Gautham's design, same-origin backend routing and the privacy and terms pages. Bank name and account number are optional at organiser registration.

Session-recovery release 0c66a7af993adad6c4c2f6054847226043d903cd is live on www.newfind.events (Vercel DwSxoGsxYVP8HKQZifFdWLqaLLtH, Ready). A live browser confirmed that the previously failing dashboard redirects its expired session to sign-in and displays a clear explanation. Bank fields are labelled optional. That frontend release did not change backend containers or database schemas; the backend release is recorded below.

Cancelling an event puts it in the organiser console’s Archived tab. Public discovery and share previews omit it. An attendee following an existing link sees a cancellation notice. Existing ticket and cancellation history is retained.

Explore and “Browse all” default to all upcoming dates for the selected city. Date chips and explicit shared date ranges remain available; opening the page does not apply “This week”. The header and Explore city pickers share the displayed city and selection handler; explicit selections are saved for the homepage.

## Security hardening and admin console

The frontend admin/security changes from PRs #47–#49 are live, and the matching backend `4689484` was deployed on 23 December 2026. The guarded release completed database backup/restore checks and reported all five NewFind APIs healthy; the watched TalktoFile containers retained their existing start times.

The admin console includes organiser approval, archive-style event/account delete and restore, suspension, site-content editing and audit history. The navbar offers it only to administrators, and unverified organisers receive a clear publish-block message. The frontend also includes security headers (no script-src CSP yet), a skip link, configured-provider sign-in options, generic sign-in failures, robots and sitemap routes. Footer social icons remain hidden until configured.

The owner's existing account has been granted admin access with permission, invalidating its previous sessions. A fresh sign-in and live organiser-queue check remain pending. The approval, revocation and publish-gate flow passed isolated API tests; no real applicant was approved or revoked during this release.

## Search and marketing foundations (web)

Home, `/explore` and `/event/[id]` send their listings in the HTML (regenerated every 30 minutes; events every 5). City pages: `/events`, `/events/<city>`, `/events/<city>/<filter>`, `/events/<city>/feed.xml` for ten cities, plus `/fr/bruxelles` and `/nl/brussel`. A city page with under 5 upcoming events, or a filter with under 3, is served `noindex` and left out of the sitemap; it joins by itself when the catalogue grows. City pages are generated on their first visit and the sitemap on request, not during the build, which would exceed the API's rate limit and publish them empty. Brussels has few listings, so its weekend and category pages are mostly in that state.

**Off until configured** (`HANDOVER.md` → *Search engines and marketing*): Search Console and Bing verification, Vercel Web Analytics, the weekly-email link, and NewFind's social profiles (`lib/social.ts`, empty because none is confirmed yet).

**Known wrong:** Explore's "Free" filter returns imported listings whose price is unknown, because the feeds' missing price is stored as 0. The city pages' "Free" filter excludes them.

## Verification

The exact deployed backend commit passed 81 automated tests and 4 subtests; 1 optional verified-restic-executable integration test was skipped. The suite uses isolated services, SQLite databases and mocked external providers. It covers unauthorised/admin access, approval reasons, organiser approval and revocation, publish gating, audit records and session invalidation. These results do not establish that the full approval journey has run in production.

Live read-only checks returned 200 for the gateway and public site-content endpoint, 401 for anonymous access to the organiser admin API, and 404 for disabled API documentation. Online searches in upper/lower letter case returned the same listings. Existing-account sign-in, dashboard and profile access worked, and the account was correctly denied admin access before its authorised role change. Renewed admin sign-in and the live queue check remain open.

Earlier frontend TypeScript, build, lint and browser results are historical; they were not rerun for this backend-only deployment. Detailed older coverage is in Eventmind_files/NEWFIND_QA_20261127.md. Real-device and full production-journey sign-off remain outstanding.

## Free European listings

The European-launch frontend retains European city presets, Brussels as the default, explicit saved city choices and original-source links for OpenAgenda and Helsinki listings. Backend `4689484` includes duplicate protection, separate online-event import and case-insensitive event-format search.

The release refresh processed 1,001 valid listings (955 OpenAgenda and 46 Helsinki), upserted all 1,001 with zero failures/errors, and listed 998 after hiding 3 duplicates. These are refresh-batch counts, not the total public catalogue. Stored-duplicate cleanup reported 3 hidden and 0 shown. Public online search returned listings successfully.

The twice-daily free-listing refresh timer is enabled. Paid API imports were not activated. Coverage remains uneven by city and source.

## Remaining work

Renewed admin sign-in and a live read-only organiser-queue check remain pending. Live organiser registration, event creation, booking and approval/revocation mutations still need verification with approved fixture details. No production test accounts, tickets or messages were created during this release. Mobile touch, real-device and production concurrency checks remain open. Facebook sign-in and paid checkout are outside the free catalogue release.

Communities remain parked for Phase 2. Gautham's UI is preserved. The release guard confirmed the watched TalktoFile containers were not restarted.
