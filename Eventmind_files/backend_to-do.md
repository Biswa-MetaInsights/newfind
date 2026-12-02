# NewFind: backend to-do

> Collected from Gautham's review of "New page vs Old page" (2026-11-16/17). Backend issues and open
> product questions only. Frontend items live in `frontend_to_test.md`.
>
> ⚠️ **Some of these may exist only on the locally hosted sites and not on the server deployment.**
> Local-only causes: no SMTP settings, `APP_PUBLIC_URL` pointing at `localhost:3002`, no
> `/app/data/geonames.sqlite` outside Docker, `NEWFIND_BACKEND_ORIGIN` unset. **Re-check each item on
> the deployed server before treating it as a real bug.**
>
> File paths are under `backend/`. Line numbers are from 2026-11-17 and drift; grep the snippet.
>
> **Updated 2026-12-01.** Checked against upstream `Biswa-MetaInsights/newfind` `main` (Biswajith, 13–29 Nov). Anything upstream fixed is removed here, or cut down to the part that is still open. Those frontend fixes were applied to this branch the same day (`dbf3527`) and `main` was merged in (`65d7e35`). Section 14 lists what needs Biswajith's attention.

---

## 1. Event search: dates and online events
- **Fixed by Biswajith on `main` (commit `6042f4b`, 28 Nov, frontend only; on this branch since `dbf3527`):** Explore now sends a date-only `date_to` as end of day (`…T23:59:59.999999Z`), so **Today** and the last day of **This week / This month** work. It takes the Online path (format only, no `lat`/`lng`) whenever the format is Online. The hero "Free" and "Online" quick picks start from today with no end date. `/explore` opened directly follows the navbar city once the location store has loaded (the old section 1c is closed).
- **Still open, backend:** `date_to: Optional[datetime]` (`services/event/app/api/event_endpoints.py:191`, filter at `:226`) still reads a date-only value as 00:00, so any client other than Explore that sends one gets the old behaviour. Comparisons are also UTC-naive, not in the event's own time zone. **Suggested fix:** treat a date-only `date_to` as end of day (`start_date < date_to + 1 day`).
- **Still open, backend:** a geographic search drops online events (`event_endpoints.py:241`, `if event.event_type == 'Online': continue`; `:236-249` also drops events without coordinates). See 1a.

### 1a. Online events vanish when a location is sent (backend half)
- **What is left.** Explore no longer triggers it (see section 1), but the backend still widens `event_type=Online` to `['Online', 'Hybrid']` (`event_endpoints.py:222-224`) and, as soon as `lat` is present, skips every `'Online'` row (`:241`). Online events are stored with no real coordinates (0,0), so a radius cannot apply to them. Any client that sends `lat`/`lng` with the Online format gets only Hybrid events near the city, usually none.
- **Ideal behaviour.** A geographic filter must not exclude online events: either skip the radius check for `Online` rows (return them with `distance_km: null`), or ignore `lat`/`lng` when `event_type` is exactly `Online`. Hybrid events keep the radius because they have a venue.

### 1b. "Free" and the default date window (open questions)
- **Product question for Gautham.** The hero "Free" chip is fixed upstream (it now starts from today with no end date), but `/explore` opened with no dates at all still defaults to **"This week"** (`DEFAULT_PRESET = "week"`, `explore/page.tsx`). Should it default to "Any date (upcoming)" with the presets as optional narrowing? The default hides events for everyone who arrives without a date.
- **Backend behaviour to confirm is intended.** Free is sent as `price_max=0`, and the backend then also requires `source == 'native'` (`event_endpoints.py:229-231`), so free external listings (Ticketmaster, OpenAgenda) never appear under "Free".

## 2. Account recovery and sign-in
- **Forgot password cannot work locally.** `services/auth/app/api/recovery.py:117` returns 503 "Email recovery is not configured yet" when `mail_ready()` is false (`:126` does the same for request-verification). Readiness needs `SMTP_HOST`, `SMTP_FROM` and `APP_PUBLIC_URL` (`shared/mail.py:8-9`). There are no `SMTP_*` values in the local `.env`.
- **Reset links point at the wrong site.** The link is built from `APP_PUBLIC_URL` (`recovery.py:109`), which is `http://localhost:3002` locally, and Old page has no `/reset-password`.
- **Social sign-in** only accepts a start from `APP_PUBLIC_URL` (`oauth.py:91-93`, 403 "Start social sign-in from NewFind"), so it fails from `localhost:3000` while the value is `:3002`. The buttons also stay disabled while no Google/Facebook keys are configured.
- **⚠️ Gautham's addition (verbatim intent):** "This is great, but what if the user doesn't receive the email on the first try? There should be an option to **resend the email after about 5 minutes**, and if that doesn't fix it either, an option to **contact us** (via email or phone number)." Applies to password reset and to email verification. Needs: resend cooldown (server-enforced), a visible support contact, and a limit on resends.

## 3. Passwords
- **Different minimums in different places:** sign-in form 8, sign-up form 10, reset 10 (`AccountRecovery.tsx:14`), **backend register 8** (`auth_schemas.py:14`), **backend login unlimited** (`auth_schemas.py:26-28`). Gautham: sign-in and sign-up should ideally have the **same** minimum.
- **Maximum is 72** (frontend `maxLength`, backend 72-byte validator at `auth_schemas.py:17-21` and `recovery.py:92-96`). 72 is bcrypt's input limit (`services/auth/app/services/auth_service.py:11,16`). Gautham: 72 seems too high; **16 or 20** may be a better upper limit. Note: most security guidance prefers a *higher* cap, so confirm this is intended. Lowering it means changing the validators and the truncation together.

## 4. Locations and time zones
- **`GET /event/locations` reads `/app/data/geonames.sqlite`** (`shared/places.py:7,13-14`, overridable with `LOCATION_DB`; `shared/import_places.py` builds it). Outside Docker the file is missing, the search returns `[]`, and the frontend falls back to a built-in city list **without a time zone**. Result: choosing Tokyo on the create form keeps `Europe/Brussels`, and the saved start time is off by the difference (8 h).

### 4a. Create form: time zone and error handling
Frontend code (`app/organizer/create/page.tsx`) driven by backend behaviour; also listed in `frontend_to_test.md`. Three separate problems:
1. **The time zone does not follow the chosen city on the fallback list.** The city picker calls `setEventTimezone` only when the picked city has a `timezone` (the `LocationSelector` `onChange` handler at the "Event location" field). Cities from the built-in fallback list (used whenever `/event/locations` returns nothing, see above) have none, so `eventTimezone` stays at its default `"Europe/Brussels"` (state initialiser near the top of the component). Choosing Tokyo and entering 19:00 saves 19:00 Brussels time, which is 03:00 the next day in Tokyo (an 8-hour shift in winter, 7 in summer).
2. **The time zone is a free-text box.** The "Event time zone" input accepts any text and offers a short datalist of 12 zones. A typo or a non-IANA value ("IST", "Europe/Brusels") passes the form. The backend rejects it with 422 "Choose a valid IANA time zone" (`services/event/app/schemas/event_schemas.py:18-25`); in the browser the same bad value makes the time conversion throw first (`lib/event-time.ts`).
3. **Every failure becomes the same sentence.** The submit handler ends in `catch { setError("Failed to save event. Please check all fields and try again.") }` and drops the real error. Things lost behind it: the friendly messages `eventTimeUtc()` already throws, "Enter a valid event date and time." and "This local time does not exist because the clocks change. Please choose another time." (`lib/event-time.ts:8,18`, a time inside a daylight-saving gap); an unknown time zone name; the backend's 422 field messages (title or organisation name too long, capacity, price); 401 (session expired), 403 (no organiser profile) and 5xx or network errors.
- **Ideal behaviour.**
  - **Derive the zone from the place.** `/event/locations` should return a `timezone` for every result, and the fallback city list should carry one too (or the backend resolves a zone from `lat`/`lng`). The form shows the zone as a derived value with a "change" control, so Tokyo gives `Asia/Tokyo` with no extra step.
  - **Pick, don't type.** Make the zone a searchable list of valid IANA names (`Intl.supportedValuesOf('timeZone')`), not free text, so an invalid zone cannot be entered.
  - **Say what went wrong, next to the field.** Show client-side validation messages inline (date/time, time zone, the daylight-saving gap). Parse the backend's 422 `detail` list (each item names the field in `loc` and a readable `msg`) into per-field messages. Give 401, 403 and 5xx/network their own short messages ("Your session expired, sign in again", "Set up your organisation first", "Something went wrong on our side, try again").
  - **Backend side:** keep the strict validator, keep its messages human-readable and stable, and return the zone with every location result.

## 5. Uploaded images
- Cover images are saved as the relative URL `/api/user/assets/<id>` (`services/user/app/api/assets.py:59`). They only display when the Next.js app proxies `/api/*`, i.e. when `NEWFIND_BACKEND_ORIGIN` was set at dev-server start (`next.config.ts`). It is not in `.env.local`. Such an event also cannot be edited on Old page (its edit dialog rejects `/api/...` image links).

## 6. Organiser console data
- **`checked_in_at` has no time zone** (`services/ticketing/app/models/ticket.py:36`, set with `datetime.utcnow()` at `management.py:101`, returned without a "Z" at `:83,105`), so the frontend shows it shifted by the viewer's UTC offset. `purchased_at` is also naive, but the attendee endpoint appends "Z" (`:82`).
- **Attendee rows** (`management.py:56-91`): `phone` is always `''` (`:80`), `status` is always `'Confirmed'` even after check-in (`:82`), `repeat` is always `''` (`:82`). `q` search is applied after fetching and skips pagination (`:78,91`).
- **Raw ISO dates in the console:** the "next-up" date and the attendees' "Booked" column arrive as ISO strings (`management.py` around `:159` for next-up). The frontend prints them as-is today (`events/page.tsx:349`, `attendees/page.tsx:400`, `earnings/page.tsx:259`); the backend should return them with an explicit zone, or the frontend should format them.

- **Earnings: the "Show totals in" currency picker is unreachable** (`organizer/(console)/earnings/page.tsx`, near the "has not settled anything yet" branch). The `<select>` is rendered only inside the branch for "the picked event has no earnings row", so in the normal view it never exists. An organiser with events in more than one currency sees only the first row's currency (`currency = params.get('currency') || allRows[0]?.currency`) and the page silently hides every row in another currency (`.filter(r => r.currency === currency)`). The overview payload already carries `revenueByCurrency` (`management.py` around `:150`), but the earnings page does not use it.
  - **Ideal behaviour:** the picker appears whenever the organiser has more than one currency (or the page shows one total per currency); other-currency rows are never silently dropped; no conversion between currencies unless a rate source is agreed. Frontend work, listed here at Gautham's request.
- **Raw ISO dates (frontend now formats them; the backend should still send a zone).** The next-up `when` and each earnings row's `when` are the event's raw `start_date` string (`management.py:145,166`), and the attendees' `booked` is `purchased_at.isoformat() + 'Z'` (`:82`). The console now prints them in the event's own time zone, e.g. "04 Dec 2026, 19:00 CET" (2026-11-17), by looking the event up in the organiser's event list. **Ideal:** include each event's `timezone` in those three payloads so the frontend needs no lookup, and fix `checked_in_at` (above) so the check-in time can be formatted the same way.

## 7. Registration status is shown inconsistently
- The organiser's status chip (`EventStatus.tsx:115-121`, `lifecycleOf`, 4 states) and the event/booking page (`lib/registration-state.ts:4-15`) derive state differently:
  - an event whose end time has passed but status is still `published` shows **"Live / open for new joins"** on the chip and **"Event ended"** on the booking card;
  - a `completed` event shows the chip **"Registration closed"** but the booking card **"Event ended"**;
  - a `published` event that has already started shows the chip **"Live"** but the booking card **"Registration closed"**.
- Cards and Explore badges have no "closed" or "ended" badge at all (`EventBadges.tsx:134`, `card-adapters.ts:72`), so `registration_closed` events look the same as open ones in lists.
- `registration_closed` **does** exist in the backend (`services/event/app/models/event.py:11-16`). Several comments in `EventStatus.tsx` (`:51-73`, `:179-181`) still say it doesn't; they are stale. Needs one agreed status model shared by the backend and both views.

## 8. Unlimited capacity (capacity 0)
Event page and booking handle it correctly now. Leftovers:
- The AI prompt says "Capacity: 0 attendees" (`services/event/app/api/chat_endpoint.py:82`).
- The publish dialog warns "The page will show Sold Out and nobody can book" for capacity 0 (`PublishEventModal.tsx:38,84-89`), which is wrong.
- The create form rejects capacity below 1 (`organizer/create/page.tsx:519-520`) while the edit dialog allows 0, so unlimited can't be chosen at creation.
- The console shows "5 of 0 · 0%" (`organizer/(console)/events/page.tsx:357`).

## 9. Product questions (not bugs)
- **Is 200 km the right radius for the city row** on the home page? (`app/page.tsx:25`; Old page used 100.)
- **In which phase shall we enable paid events?** Paid booking is blocked today (`services/ticketing/app/api/ticket_endpoints.py:65`); checkout says "Payments are disabled during initial testing".
- **Service fee should be a percentage of the ticket price, not a fixed amount.** Today it is a flat `SERVICE_FEE = 2.5` on the frontend (`checkout/[id]/page.tsx:17`) shown in the event's currency (so 2.5 JPY or 2.5 INR too); the backend hardcodes `buyerFee: 0` (`management.py:146`). Compute it server-side, per currency, as a percentage.
- Ticket cap: backend allows 1 to 10 per booking (`ticket_endpoints.py:30`); the frontend has no cap, see `frontend_to_test.md`.
- Organisation name length: see section 13.
- **Question for Biswajith: how is the frontend (the Next.js app) deployed and updated?** `STATUS.md` → *Deployment boundaries* says the existing Vercel project and `www.newfind.events`; the repo's only Dockerfiles are the backend's (`backend/**/Dockerfile`), and an earlier commit message mentions an isolated Hetzner deployment. Gautham does not know. Why it matters: (1) if the frontend is copied or built from a checkout (manually, on Hetzner or anywhere), `frontend_testing/` (test scripts, `accounts.local.json`) and `.env.local` must be excluded from the copy; (2) the dev flags are `NODE_ENV`-gated, but the production environment must still not set `NEXT_PUBLIC_SKIP_*` or `NEXT_PUBLIC_DEV_*`; (3) `STATUS.md` should then say the one true method.

## 10. AI Event Assistant: should everyone get it?
**Current state.** The widget is hidden for everyone in real mode (`event/[id]/page.tsx:524`, `isDummyMode && <EventChatWidget/>`). The backend endpoint exists (`POST /events/{event_id}/chat`, `services/event/app/api/chat_endpoint.py:99`) but answers only the organiser and ticket holders (403 otherwise), needs `OPENAI_API_KEY` (503 otherwise), and `docker-compose.yml:206-235` does not pass that key to the event service, so a Docker deployment returns 503. Old page shows the widget to everybody. `TODO.md` §7b already holds an undecided question about non-registered users.

**Gautham's question:** *Should we enable this for all users? Maybe that's better, because what if users would like to know something that's already published but couldn't spot it? What are the risks involved with this decision?*

**Risks to weigh:**
1. **Cost and abuse.** Anonymous traffic would hit a paid API. Needs per-IP and per-user rate limits, a daily cap, and a kill switch.
2. **Wrong answers.** A model can invent a price, time, refund rule or address. Answers should be grounded only in the event's own fields and say "ask the organiser" otherwise.
3. **Prompt injection.** Event descriptions are written by organisers. A malicious description can try to steer the assistant. Treat event text as data, not instructions.
4. **Data exposure.** Public users must not receive draft, unlisted or other private event data, attendee lists, or organiser contact details through the assistant.
5. **Privacy and legal.** What gets sent to the AI provider (user questions, event text) and where it is stored; a notice for users; GDPR basis.
6. **Moderation.** Offensive or off-topic use, and organiser-written text that is itself unsafe.
7. **Availability.** Provider outages should degrade to "assistant unavailable", never break the event page.
8. **Expectation.** If it is visible to everyone, it becomes a promise on every event page. Old page's home copy already promises it, and the same copy may come back to New page (see the FeatureBand reminder in `frontend_to_test.md`).

**Middle options:** signed-in users only; show it only on published public events; limit questions per day; start with a "suggested questions" set that needs no free text.

## 11. Other notes
- Postponement and cancellation **do** notify: an in-app notice plus an email outbox row for every current ticket holder (`services/event/app/api/workspace.py:101-110`, mail worker `:249-270`). Email only goes out when SMTP is configured, so locally it is in-app only. The note "Email delivery depends on the configured email service" in `EditEventModal.tsx:575` is accurate; the comment in `EventStatus.tsx:68-73` that "nothing sends" is stale.
- `/event/recommendations` (signed-in only, `workspace.py:274-296`) is what New page's "Suggested for you" uses. Old page's "Recommended" tab filters for a `recommended` badge that `/event/search` never emits, so it is effectively always empty.
- Old page's docs say the dev bypass was removed, but its code still has it (`lib/dev-flags.ts`).
- `backend/scripts/seed_events.py` is stale: it posts with a placeholder organiser that the gateway now rejects (`event_endpoints.py:62-63`, `gateway/access.py` organiser-profile check). Replaced by the seeding tools in `frontend_testing/`.

## 12. Dashboard "Tickets" tab: backend half still open
- **Fixed by Biswajith on `main` (commit `6042f4b`, frontend only; on this branch since `dbf3527`):** `lib/bookings.ts` no longer loses the whole list when one event cannot be read. A failed lookup becomes an "Event unavailable" card (`eventUnavailable: true`, no QR request) and the other tickets still load. Lookups are shared per event.
- **Still open, backend.** `GET /ticket/user/{id}` returns bare ticket rows (`ticket_endpoints.py:128-135`: id, event_id, price, QR hash, purchase time, no event data). The frontend now accepts an optional `event` summary (`title`, `start_date`, `timezone`, `currency`) on each row and uses it when present, but the backend does not send it, so the tab is still N+1: 20 tickets means 21 calls on every load. **Fix:** resolve the summary server-side in one call (plus the event's status, and image/city if the card needs them). If the event no longer exists, return the ticket with `event: null` so the "Event unavailable" card is deliberate rather than a fallback.
- **Policy question (unchanged).** I found no delete route in the event service (an event is cancelled or postponed, which notifies holders). So this happens when a row is removed outside the app (admin or database clean-up, a test reset) or an event stops being readable. Decide what a ticket holder should see and be owed in that case (refund note, contact link).

## 13. Organisation name length limit
- **Today.** The backend allows at most **120 characters** on an event's `organization_name` (`services/event/app/schemas/event_schemas.py:11` create, `:137` edit). The create form's "Organisation name" field (`organizer/create/page.tsx`) has **no `maxLength`**, so a longer name is typed without any hint and is then rejected with a 422 that the form shows only as "Failed to save event" (see 4a).
- **What Gautham asked for:** a suitable limit. **Proposal:** keep **120** as the one number (it already is the stored limit, it comfortably fits real organisation names, and the event title allows 200), and make every surface agree with it: `maxLength={120}` and a live counter ("37 / 120") on the create form and the edit dialog, and the backend's message shown next to the field if it is ever exceeded. If a shorter limit is preferred (for example 80, so a name never wraps on a card), change the backend validator and the form together, and check existing rows first (`select max(length(organization_name)) from events`).
- **Also check:** the organiser profile's own organisation name field on `/organizer/onboarding` should use the same limit; I have not compared them.

## 14. For Biswajith: `main` vs this branch
> Found 2026-12-01. This branch (`integration/gautham-live-features`, which includes PR #18) and `Biswa-MetaInsights/newfind` `main` had diverged at `30b3e96`. `main` had 10 commits of frontend work and docs (13–29 Nov). This branch had 64 commits of backend, ops tooling and tests. Both are now joined: the frontend fixes were applied (`dbf3527`) and `main` was merged in (`65d7e35`), so nothing from `main` is missing here. **`main` still lacks what this branch has.** Nothing on `main` has been changed. `main` is the deployed frontend (`STATUS.md` on `main`: live on `www.newfind.events`).

### 14a. Questions
1. **Where does the deployed backend's source live?** `main`'s `STATUS.md` says the production backend containers are unchanged, and the 12 Nov review on this branch recorded production `/api/auth/capabilities` returning Google sign-in and recovery as enabled. That backend code (OAuth, recovery, mail) exists only on this branch. If the backend is meant to live on `main`, a pull request from this branch into `main` brings it. If it is built from somewhere else, `STATUS.md` should say where.
2. **Is `main`'s history canonical?** Gautham's fork `Gautham-gk/eventmania` `main` and `newfind` `main` share **no common ancestor**: the same commits exist under different hashes (for example "Fixed the issue in login and seeding dummy events…" is `44d6659` on the fork and `5203ddf` on `main`). The fork's `main` cannot be fast-forwarded to `newfind` `main`. (The two `integration/gautham-live-features` branches are in sync, apart from GitHub's merge commit for PR #18.)
3. **Should the root `frontend_testing/` folder stay on `main`? Biswajith decides.** Gautham's view: it is dev-only and not needed on `main`, but harmless, and the same tree on both branches avoids another divergence. Facts for the decision: 13 tracked text files, about 100 KB. The private parts (`accounts.local.json`, `shots/`) are git-ignored. The folder is not deployed if Vercel builds only `frontend_react/apps/web` (not confirmed). The seed scripts create real accounts, events and tickets on whatever backend they are pointed at. On 2026-12-01 a guard was added (`frontend_testing/seed/lib.mjs`): every script now refuses to start if `--api`, `--event-service` or `--user-service` (or the `NF_*` env vars) is not `localhost`, `127.0.0.1` or `::1`, unless `--i-know-this-is-live` is passed. Whichever way he decides, the pull request must stay consistent: if the folder goes to `main`, keep this branch's `check-frontend-testing.mjs`; if not, keep `main`'s looser check (see 14b).
4. **Deployment method for the frontend** is still open (section 9). `main`'s `STATUS.md` now confirms the production baseline is a `main` commit on Vercel, which suggests it is built from `main`; please confirm.

### 14b. What `main` lacks (it arrives with a pull request from this branch)
"The frontend on `main` calls it" means I found the call in `main`'s frontend and no matching route in `main`'s backend tree.
- **Backend routes the frontend on `main` calls:** `/auth/oauth/accounts`, `/start`, `/complete` (`oauth.py`); `/auth/forgot-password`, `/reset-password`, `/verify-email` (`recovery.py`, `shared/mail.py`); `/user/{id}/assets` (`assets.py`); `/event/notifications` (`workspace.py`). `main` only has the older `/auth/social-login`, which nothing in the frontend uses.
- **Backend not checked against `main`'s frontend:** organiser console data (`management.py`, section 6), event locations (`places.py`, section 4), the organiser-profile check (`gateway/access.py`), `security.py`, `migrations.py`, `periodic.py`, and the Ticketmaster and OpenAgenda importers.
- **Event search:** `main`'s `event_endpoints.py` is an older version (no `source == 'native'` rule for Free, different filtering). Sections 1, 1a and 1b describe this branch's version.
- **Deploy tooling:** the backend Dockerfiles and `.dockerignore`, `docker-compose.yml` (about 340 lines differ), and 16 scripts: releases (`release_core`, `release_oauth`), proxy (`apply_proxy`, `prepare_proxy`), server setup (`prepare_hetzner_env`, `newfind_preflight.sh`), backups (`database_backup`, `offsite_backup`), monitoring and alerts (`monitor_core`, `operations_alerts`, `operations_config`), mail and Google setup (`mail_readiness`, `configure_google`), and event imports (`sync_external_events`, `sync_openagenda`, `sync_openagenda_host`).
- **Tests:** 12 backend test files and 2 live smoke scripts (`smoke_live.py`, `smoke_professional.py`): social sign-in security, recovery, core journeys, the booking contract, 10,000-listing paging, operations safeguards, imports and migrations.
- **`frontend_testing/` (repo root):** whether it goes to `main` is Biswajith's call (14a, question 3). It now has a live-backend guard. This branch's `check-frontend-testing.mjs` requires the folder, while `main`'s copy no longer does, so the pull request has to match his decision or `type-check` fails on `main`.
- **Other docs:** `frontend_to_test.md`, `review_resolution_plan.md`, `OPERATIONS_READINESS.md`, `GAUTHAM_FRONTEND_INTEGRATION_QA.md` and this file.

### 14c. Where `main`'s new frontend relies on the backend (please confirm)
- **Any 401 now signs the user out** (`packages/api/src/client.ts`, 27 Nov). The exceptions are the login/register/social-login/oauth/password/email routes. Check that no endpoint returns 401 for a reason other than an expired or invalid token (a permission problem should be 403), or users will be logged out by mistake.
- **Cancelled events are hidden in the browser** (`eventsSource.search` filters `status === "cancelled"`; the organiser console gets an "Archived" tab). This needs `status` to be present on every event the search and recommendations return.
- **Bank details are optional at organiser registration** (`7cfe2fa`, 26 Nov). Confirm the organiser-profile API accepts blank bank name and account number, and decide what a paid event does for an organiser with no account on file (section 9, paid events).
