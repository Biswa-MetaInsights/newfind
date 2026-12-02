# NewFind — Current State

Last reviewed: 2026-11-27

## Frontend release

The current production baseline is 7cfe2fa974293ce3504903ea32c3983fed05444d, assigned to www.newfind.events. It retains Gautham's design, same-origin backend routing and the privacy and terms pages. Bank name and account number are optional at organiser registration.

Session-recovery release 0c66a7af993adad6c4c2f6054847226043d903cd is live on www.newfind.events (Vercel DwSxoGsxYVP8HKQZifFdWLqaLLtH, Ready). A live browser confirmed that the previously failing dashboard redirects its expired session to sign-in and displays a clear explanation. Bank fields are labelled optional. Backend containers and database schemas are unchanged.

Cancelling an event puts it in the organiser console’s Archived tab. Public discovery and share previews omit it. An attendee following an existing link sees a cancellation notice. Existing ticket and cancellation history is retained.

## Verification

61 automated tests passed across the session client/store, event registration rules and isolated gateway/service journeys. One optional backup test was skipped. The TypeScript check, production build and focused lint passed; one existing Navbar warning remains. The shipping TypeScript booking client passed booking/retry/restart/account-isolation checks against isolated services. Live read-only checks passed for discovery and the public application pages.

Detailed coverage and limitations are in Eventmind_files/NEWFIND_QA_20261127.md. Automated test results do not constitute a full live-production or real-device sign-off.

## Remaining work

Live organiser registration, event creation and booking still need verification. The requested live organiser submission awaits approval of the exact contact/address details. No production test accounts, tickets or messages were created during this run. Mobile touch, real-device and production concurrency tests remain open. Facebook sign-in, paid checkout and external catalogue activation are not part of this correction.

Communities remain parked for Phase 2. Gautham's UI and existing backend permission checks are preserved. Other hosted applications are unchanged.

## Gautham's frontend work (kept from the integration branch)

> ⚠️ Written before PR #18 was released to `main` (2026-11-29, `19daf8c`). Statements below that say "local only" or "not deployed" may now be live. Confirm against the deployed site before relying on them.

**Local only, not deployed:** the home hero is now `HeroChatCollage` (four tilted polaroids around a fake group chat; its search bar + quick picks are parked, `PARKED_README.md`; from the "Photos 1 — polaroids" mockups) in place of `HeroCarousel`, which was deleted. It uses borrowed photos from `public/hero/`; the briefed pottery / run-club / gig shots are still to come. The live site above still serves the old hero until this ships.

**Also local only (review round, 2026-11-17):** Communities are parked from users again — no nav entry, `/communities` and `/community/*` redirect home, OG/story images 404, no community section on the create form (APIs untouched). Explore's map is parked and its location control is the navbar's `CityPicker`. Home's separate "Suggested for you" carousel is now a tab after "All" in the main row, shown only when signed in, in the city row for in-person/hybrid recommendations and in the Online row for online/hybrid ones. Explore's city picker is outlined like its neighbours. The event-page zone label is an abbreviation that follows the date (CET in winter, CEST in summer, EST/EDT, IST…), falling back to "GMT+9" where none exists (`lib/event-time.ts`; dashboard ticket cards and the organiser console's dates use the event's own zone too, never the browser's); the navbar city tooltip shows on laptop/desktop only. Details in `PARKED_README.md`. Dev tooling (development builds only, never deployed): the organiser-setup bypass and its strip on `/organizer/onboarding` ⇄ `/organizer/create` are back, with an assistant-in-real-mode flag (the dev banner is parked), all in `frontend_testing/` (README there). The same folder now holds the live-backend seed and reset scripts (throwaway account per signed-in state, demo event per UI state, with a fixture-to-page checklist), CDP mocks for the notification bell and social sign-in, scenario screenshots (deleted event, time zone), the New page vs Old page chat demo, and Mailpit notes (Mailpit itself is not installed). `backend/scripts/seed_events.py` is replaced and no longer works. Production still requires organiser onboarding: a production build compiles both dev flags to `false` even with their env vars forced on, but the unreachable `BypassStrip` text ("Dev bypass on…") still ships in two client chunks (`frontend_to_test.md` §5 #4). Checked locally 2026-11-17: signed-in (organiser, participant) and signed-out responsive sweeps at nine widths show no overflow; the `type-check` guard fails when either `frontend_testing/` folder or a required file is missing and passes when restored.

**Also local only (type scale, 2026-11-18):** every font size is one of nine role classes (`text-meta` … `text-display`) whose px per breakpoint live once in `globals.css`'s *Type scale* block, brought down ~10–15% to common web sizes on every page, public ones included (floor 15→14px, body 18→16px, buttons 18–20→15–16px, card titles 20→18px). Images and buttons came down too: the event and community hero banners are 360/440/520px tall (was 420/520/600), the home collage is ~12% smaller (polaroids 176–194px wide, column 420px) and tall-padded buttons are `py-3`. No Tailwind default sizes (`text-xs`/`sm`/`base`) remain outside dead `EventCard.tsx`. The navbar is 56px (64px from `lg`), card grids gained a 3-up `lg` step, and home below the hero, `/explore` and the `/event/[id]` rails sit in the 1400px column. No `text-[Npx]` remains except the OG/story image routes, dead `EventCard.tsx` and `HeroChatCollage`'s polaroid art. Rationale in `DESIGN_NOTES.md` §8. Checked locally 2026-11-18: signed-in and signed-out sweeps at nine widths show no overflow; `type-check` passes.

**Also local only (compact below 1024px, 2026-12-01, in review):** phones and tablets get one compact type set (12px floor, 14px body/buttons), compact spacing, and size classes on every control (`nf-btn` 44px, `nf-btn-sm` 34px, `nf-input` 44px, 44px invisible tap areas, all in `globals.css`); smaller navbar/footer logo and home hero below `lg`. Laptop render verified unchanged by a computed-style diff of 57 screens at 1280px. Round 2 of his review applied (phone/tablet layout fixes per page; all-device: one-row card date·time·venue, venue on tickets, coloured profile interests, Explore price row, agenda When/What row, venue before city on create, underlined Back to home; ticket `seat_info` "General Admission" parked). Rounds 3–4 applied (2026-12-02): the organiser "Manage attendees" sticky bar parked at every width; draft Publish in a Book-Now-style bar at every width (hero-row button parked, round 5); console tables become cards below `lg`; phone dashboard 2×2 tabs and compact ticket rows; tablet navbar shows messages/bell/avatar from `md`; event assistant hidden under dialogs below `lg`; event page two columns from `md` (round 5). Every phone/tablet list item is now fixed or closed by his decision. Awaiting his review.

## Backend and operations

The existing isolated NewFind backend has persistent accounts/profiles, native event creation and lifecycle, geographic search, free booking, owner-scoped attendees/check-in, conversations, communities/reviews and notification/email outbox support. Prior live release and restart tests are historical evidence; this frontend rollout does not replace backend containers or alter schemas.

Google provider configuration was previously activated and one real login/session was verified before the frontend rollback. Reconnecting a button is not evidence that a new signup, linking or returning-login journey works on the new candidate. Facebook remains disabled until configured.

Local backups and health checks were previously activated; paid off-server backups remain deferred. TalktoFile and unrelated host workloads must remain untouched.

## Remaining activation and evidence

- External event providers require valid private host credentials/permissions and a verified import/refresh. No live catalogue activation is claimed.
- Paid tickets, Stripe completion/webhooks, ticket tiers, refunds/settlements and paid AI inference are not released.
- Real-device/mobile/accessibility, authenticated browser journeys, Google provider flows and production concurrency/error observations remain distinct from isolated automated checks.

## Deployment boundaries

Use the existing Vercel NewFind project and `www.newfind.events` domain. Keep Gautham's design. Preserve the existing NewFind backend, private databases/Redis, Compose isolation and unrelated TalktoFile services. Never publish secrets or restore a backup over live records as part of a frontend release. ⚠️ Unconfirmed (2026-11-17): Gautham does not know how the frontend is deployed (he half-remembers a manual Hetzner deploy); Biswajith knows. The question is in `Eventmind_files/backend_to-do.md` §9. Confirm before deploying.
