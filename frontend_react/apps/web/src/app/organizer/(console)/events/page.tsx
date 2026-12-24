// ─────────────────────────────────────────────────────────────────────────────
//  Organiser console — Events. The console's landing page and its only events
//  surface.
//
//  ⚠️ THIS ABSORBED THE DASHBOARD on 2026-09-07 (Gautham). There were two
//  sections rendering the same rows off the same `toConsoleRows` — a five-row
//  preview with a "See all events →" link, and this table — so the Dashboard was
//  removed and its overview band moved to the top of this one. `/organizer` is
//  now a redirect here (see app/organizer/page.tsx). **Do not split them back
//  apart**, and do not re-add a truncated events table anywhere.
//
//  Three bands, in the order an organiser actually needs them:
//    1. The NEXT event, on the white panel inside its brand-green border, with
//       the things waiting on them beside it. The answer to "what do I have to
//       do today" should not require a click.
//       ⚠️ **THE PANEL HAS ONE ACCENT AND IT IS GREEN** (Gautham, 2026-09-11).
//       Every terracotta mark on it went: the chip beside the title, the
//       sold-percentage, the progress bar, the "Notifications" label, the todo
//       glyphs and the solid "Open event page" button. Its five inner blocks
//       went from solid green to white cards at the same time. Do not
//       reintroduce a second accent here — the rest of the console still uses
//       terracotta and this band deliberately does not.
//    2. Portfolio roll-ups.
//    3. The full table — every event, filterable and sortable.
//
//  The hero and the notifications column read from `organizerSource.overview()`,
//  which is fixtures in dummy mode and null in real mode — so in real mode the
//  hero falls back to the organiser's genuine next event and the column says
//  plainly that it has nothing to read from yet. Nothing here invents a figure:
//  see the note on NotBuiltYet in ConsoleUI. The "Unread chats" group under it
//  is the one part with a live source in both modes — see `buildUnreadChats`.
//
//  Eight columns have no honest narrow layout, so the table keeps its width and
//  scrolls inside the card — the standing rule in CLAUDE.md.
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { T, useT, type Translate } from "@/lib/i18n";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { CurrencyCode } from "@eventmind/types";
import { useChatUnreadStore } from "@eventmind/store";
import { organizerSource, isDummyMode } from "@/lib/data-source";
import { formatPrice } from "@/lib/currency";
import {
  CONSOLE_TABS, PRICE_FILTERS, ROW_SORTS,
  bucketCounts, filterAndSortRows, toConsoleRows,
} from "@/lib/organizer-rows";
import type { PriceFilter, RowSort, ConsoleRow } from "@/lib/organizer-rows";
import { useOrganiser, useOrganiserEvents } from "@/components/organizer/useOrganiser";
import { formatEventMoment } from "@/lib/event-time";
import { TAG_SHAPE } from "@/components/EventBadges";
import {
  Card, InkPanel, InkStatTile, StatTile, MicroLabel, Pill, Tabs, ProgressBar,
  FilterSelect, ConsoleButton, EventThumb, RowAction, RowMenu,
  TableScroller, TableHead, TableRow, TableFooter, EmptyState,
} from "@/components/organizer/ConsoleUI";
import { EarningsIcon, EditIcon, ChatIcon } from "@/components/organizer/ConsoleIcons";

/** Wider first column + minWidth than before: the rows carry a 56px thumbnail
 *  and the type sits on the site's scale rather than at the floor. */
const TEMPLATE = "2.5fr 1fr 1fr 1fr 1fr 0.8fr 116px";
/** Column names — the head row, and the card labels below lg. */
const COLS = ["Event", "When", "Where", "Sold", "Revenue", "Check-ins", <span key="a" className="text-right block"><T>Actions</T></span>];

export default function ConsoleEventsPage() {
  const tr = useT();
  const { organiserId } = useOrganiser();
  const { data: events = [], isLoading } = useOrganiserEvents(organiserId);
  const { data: overview } = useQuery({
    queryKey: ["organizer-overview"],
    queryFn: () => organizerSource.overview().then((r) => r.data),
  });
  const { data: attendees = [] } = useQuery({
    queryKey: ["organizer-attendees"],
    queryFn: () => organizerSource.attendees().then((r) => r.data),
  });

  // "live", not "all" — see the note on CONSOLE_TABS, whose first entry this
  // must stay in step with.
  const [tab, setTab] = useState<string>("live");
  const [price, setPrice] = useState<PriceFilter>("all");
  const [sort, setSort] = useState<RowSort>("soonest");

  // toConsoleRows captures ONE clock reading for the whole list — see its note.
  const rows = useMemo(() => toConsoleRows(events, tr.locale("en-GB")), [events, tr]);

  // Counts sit on the TABS, so they count the bucket only — the price filter and
  // the sort must not change them, or picking "Free" would read as events having
  // disappeared rather than as a filter being on. The footer's "N of M" below is
  // where the filter's effect is stated.
  const counts = useMemo(() => bucketCounts(rows), [rows]);
  const inTab = useMemo(
    () => (rows.filter((r) => tab === "all" ? r.bucket !== "archived" : r.bucket === tab)),
    [rows, tab],
  );
  const visible = useMemo(() => filterAndSortRows(inTab, price, sort), [inTab, price, sort]);

  // The real next event: the soonest one that has not finished. Used as the
  // hero's subject in real mode, where there is no overview fixture.
  const nextReal = useMemo(
    () =>
      rows
        .filter((r) => !r.finished && r.bucket !== "drafts")
        .sort((a, b) => a.when.localeCompare(b.when))[0],
    [rows],
  );

  const todos = buildTodos(tr, attendees);

  // Live in BOTH modes, unlike everything else on this panel — the unread map
  // is the navbar chat button's own source. See `buildUnreadChats`.
  const unreadRooms = useChatUnreadStore((s) => s.unreadRooms);
  const unreadChats = useMemo(() => buildUnreadChats(unreadRooms, rows), [unreadRooms, rows]);

  if (!isLoading && events.length === 0) {
    return (
      <EmptyState
        title={tr("No events yet")}
        body={tr("Everything you publish shows up here — tickets sold, revenue, refunds and who walked in.")}
        action={
          <Link href="/organizer/create">
            <ConsoleButton tone="green">{tr("Create your first event")}</ConsoleButton>
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {overview ? (
        <NextUpHero overview={overview} todos={todos} unreadChats={unreadChats} zone={events.find((e) => e.id === overview.next?.eventId)?.timezone} />
      ) : nextReal ? (
        <RealNextUpHero row={nextReal} />
      ) : null}

      {/* ── Portfolio ── */}
      <div className="grid gap-2.5 sm:gap-3.5 grid-cols-3 sm:grid-cols-5 lg:grid-cols-2 xl:grid-cols-5">
        {overview ? (
          <>
            <StatTile label={tr("Events run")} value={overview.portfolio.eventsRun}
              sub={tr("{live} live · {drafts} draft", { live: overview.portfolio.live, drafts: overview.portfolio.drafts })} />
            <StatTile label={tr("Tickets sold")} value={overview.portfolio.ticketsSold}
              sub={tr("↑ {ticketsSoldThisWeek} this week", { ticketsSoldThisWeek: overview.portfolio.ticketsSoldThisWeek })} tone="good" />
            {/* Ticket sales minus refunds. NOT minus the 2% — the buyer pays
                that on top, so it never leaves the organiser. See TODO.md §13
                and the header note on the Earnings page.
                ⚠️ The currency comes from the ORGANISER'S OWN EVENTS, never a
                literal — that is the rule in lib/currency.ts, and it is what a
                hardcoded "INR" here was quietly breaking. A roll-up can only
                carry one code, so the source asserts its events agree. */}
            <StatTile label={tr("Revenue")} value={overview.portfolio.netRevenue == null ? tr("By currency") : formatPrice(overview.portfolio.netRevenue, overview.portfolio.currency, { freeLabel: null })}
              sub={overview.portfolio.netRevenue == null ? tr("See each event’s currency") : tr("after refunds")} />
            <StatTile label={tr("Check-in rate")} value={`${overview.portfolio.checkInRate}%`}
              sub={tr("{checkedIn} of {pastCapacity} tickets", { checkedIn: overview.portfolio.checkedIn, pastCapacity: overview.portfolio.pastCapacity })} tone="good" />
            <StatTile label={tr("Refunds")} value={formatPrice(overview.portfolio.refunded, overview.portfolio.currency, { freeLabel: null })}
              sub={tr("{refundedTickets} of {ticketsSold} tickets", { refundedTickets: overview.portfolio.refundedTickets, ticketsSold: overview.portfolio.ticketsSold })} tone="warn" />
          </>
        ) : (
          <>
            {/* Real mode: only the figures the events endpoint genuinely supports. */}
            <StatTile label={tr("Events run")} value={events.length}
              sub={tr("{live} live · {drafts} draft", { live: counts.live, drafts: counts.drafts })} />
            <StatTile label={tr("Tickets sold")} value={events.reduce((n, e) => n + (e.tickets_sold || 0), 0)}
              sub={tr("across all events")} />
            <StatTile label={tr("Live now")} value={counts.live} sub={tr("on sale in the next 30 days")} />
            <StatTile label={tr("Check-in rate")} value="—" sub={tr("needs the check-in backend")} />
            <StatTile label={tr("Refunds")} value="—" sub={tr("needs the payments backend")} />
          </>
        )}
      </div>

      {/* ── The table ── */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Tabs
            items={CONSOLE_TABS.map((t) => ({ ...t, count: counts[t.key] ?? 0 }))}
            active={tab}
            onSelect={setTab}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <FilterSelect
              label={tr("Filter by price")}
              value={price}
              options={PRICE_FILTERS}
              defaultValue="all"
              onChange={setPrice}
            />
            <FilterSelect label={tr("Sort by date")} value={sort} options={ROW_SORTS} onChange={setSort} />
          </div>
        </div>

        <Card padded={false}>
          <TableScroller minWidth={1160}>
            <TableHead
              template={TEMPLATE}
              columns={COLS}
            />
            {visible.map((r) => (
              <TableRow key={r.id} template={TEMPLATE} labels={COLS}>
                {/* The event's own picture — the same one its card shows on home
                    and /explore. alt="" because the title sits right beside it. */}
                <div className="flex items-center gap-3 min-w-0">
                  <EventThumb src={r.image} alt="" />
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-title font-bold leading-snug" style={{ color: "var(--brand-text)" }}>
                      {r.title}
                    </span>
                    <span className="flex items-center gap-1.5 flex-wrap">
                      {/* Both chips are `EventBadge`s in all but name — solid tag
                          palette, linen label. The state's colour comes from the
                          bucket, the price's from whether it IS a price: "Free"
                          wears the same Plum the card's own Free tag does. */}
                      <Pill type={r.bucket}>{tr(r.status)}</Pill>
                      <Pill type={r.free ? "free" : "paid"}>{tr(r.price)}</Pill>
                    </span>
                  </div>
                </div>
                <div className="text-small" style={{ color: "var(--brand-hint)" }}>
                  {tr(r.when)}
                  <div className="text-meta opacity-80">{tr(r.whenSub)}</div>
                </div>
                <div className="text-small" style={{ color: "var(--brand-hint)" }}>{tr(r.place)}</div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-small font-semibold" style={{ color: "var(--brand-text)" }}>{r.sold}</span>
                  <ProgressBar pct={r.pct} muted={r.finished} />
                </div>
                <div className="text-small font-semibold" style={{ color: "var(--brand-text)" }}>{tr(r.revenue)}</div>
                <div className="text-small" style={{ color: "var(--brand-hint)" }}>{r.checkins}</div>
                <div className="flex justify-end items-center gap-1.5">
                  <RowAction href={`/event/${r.id}`}>{tr("Manage")}</RowAction>
                  {/* Inert until the row actions below have somewhere to post to. */}
                  <RowMenu disabled title={tr("Row actions arrive with the organiser backend")} />
                </div>
              </TableRow>
            ))}
          </TableScroller>

          {!isLoading && visible.length === 0 && (
            <p className="px-4 lg:px-5 py-6 lg:py-10 text-center text-small" style={{ color: "var(--brand-hint)" }}>
              {/* A filtered-to-nothing tab must say so — otherwise an organiser
                  reads "Nothing in this tab" as their events being gone. */}
              {inTab.length > 0
                ? tr(price === "free" ? "No free events in this tab." : "No paid events in this tab.")
                : tab === "drafts" && !isDummyMode
                  ? tr("No drafts yet. Save an event as a draft to see it here.")
                  : tab === "archived" ? tr("Cancelled events will appear here.") : tr("Nothing in this tab.")}
            </p>
          )}

          <TableFooter note={tr("{n} of {n2} events", { n: visible.length, n2: inTab.length })} />
        </Card>

        <p className="text-small" style={{ color: "var(--brand-hint)", textWrap: "pretty" }}>
          {tr("Row actions (⋯) will cover duplicate, unpublish, cancel & refund all, download the attendee list, and copy the shareable link.")}
        </p>
      </div>
    </div>
  );
}

// ── Hero ─────────────────────────────────────────────────────────────────────

type Overview = NonNullable<Awaited<ReturnType<typeof organizerSource.overview>>["data"]>;

/**
 * The band's title AND the event's own — one heading, inside the panel, reading
 * "Upcoming event: {title}" (Gautham, 2026-09-11).
 *
 * ⚠️ **IT MOVED INTO THE PANEL, AND IT ABSORBED THE EVENT'S TITLE.** It sat
 * above the panel from 2026-09-09, on the home page's section-heading recipe,
 * with the event's name as a separate `h2` inside — two headings a hair apart
 * saying two halves of one sentence. Now there is one line and one `h2`. **Do
 * not split them back apart**, and do not add a second heading above the panel.
 *
 * The label half is `--brand-hint` so the event's name still carries the weight:
 * a reader is looking for which event, not for the word "upcoming". Both halves
 * are the same size, because they are the same sentence.
 *
 * The "in N days" that used to trail the meta line under this is now the chip
 * beside it — see `NextUpHero`.
 */
function HeroHeading({ title }: { title: string }) {
  const tr = useT();
  return (
    <h2
      className="text-page font-extrabold leading-tight tracking-[-0.5px]"
      style={{ color: "var(--brand-text)" }}
    >
      <span style={{ color: "var(--brand-hint)" }}>{tr("Upcoming event:")} </span>
      {title}
    </h2>
  );
}

/**
 * ⚠️ **THE FRONT END SHOULD NOT BE COUNTING THESE DAYS** — TODO.md §19.13.
 * `overview.next.inDays` is a fixture figure today, and in real mode there is no
 * overview at all. A countdown computed in the browser is wrong for anyone whose
 * clock or timezone differs from the event's, which on this platform is most
 * people. This helper only spells the number the backend owes us.
 */
function inDaysLabel(tr: Translate, days: number) {
  if (days <= 0) return tr("today");
  return tr(days === 1 ? "in {n} day" : "in {n} days", { n: days });
}

function NextUpHero({
  overview,
  todos,
  unreadChats,
  zone,
}: {
  overview: Overview;
  todos: Todo[];
  unreadChats: UnreadChat[];
  /** The next event's own IANA zone: the backend sends its start as a raw ISO string. */
  zone?: string;
}) {
  const tr = useT();
  const { next } = overview;
  if (!next) return <p className="text-body py-6">{tr("No upcoming published events. Your saved events are listed below.")}</p>;
  const pct = next.capacity > 0 ? Math.round((next.sold / next.capacity) * 100) : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* ⚠️ No `image`. `tone="paper"` drops the photograph — see InkPanel. */}
      <InkPanel tone="paper">
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[1fr_300px]">
        {/* Left: the event */}
        <div className="flex flex-col gap-4 min-w-0">
          <div>
            {/* ⚠️ THE CHIP SAYS "in N days", NOT "Paid" (Gautham, 2026-09-11).
                Whether an event is paid is already on its row in the table
                below and on its own page; how long the organiser has left is
                the one thing this band exists to answer, and it was buried at
                the tail of the meta line underneath. **Do not put "Paid" back
                here** — and do not restore the duplicate in the meta line
                either, which is where this text used to live.

                It carries EventBadge's own recipe (TAG_SHAPE, gap-1.5,
                font-bold, leading-5, px-2.5 py-1.5, 16px) so it is the same
                object as the tags on this event's card and on its public hero.
                Green, like everything else on this panel. */}
            <div className="flex items-center gap-3 flex-wrap">
              <HeroHeading title={next.title} />
              <span
                className={`${TAG_SHAPE} gap-1.5 font-bold leading-5 px-2.5 py-1.5 text-small`}
                style={{ color: "var(--brand-green)", border: "1px solid var(--brand-green)" }}
              >
                {inDaysLabel(tr, next.inDays)}
              </span>
            </div>
            <p className="text-small mt-1.5" style={{ color: "var(--brand-hint)" }}>
              {formatEventMoment(next.when, zone)}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-small" style={{ color: "var(--brand-hint)" }}>{tr("Tickets sold")}</span>
              <span className="text-small font-semibold" style={{ color: "var(--brand-green)" }}>
                {tr("{sold} of {capacity} · {pct}%", { sold: next.sold, capacity: next.capacity, pct })}
              </span>
            </div>
            <ProgressBar pct={pct} hero />
          </div>

          {/* ⚠️ THREE TILES, NOT FOUR. The fourth was "Questions · unanswered",
              read off the event room's unread count; the Event rooms section
              went on 2026-09-01 and nothing counts questions any more, so the
              tile went with it rather than printing a permanent zero — the
              NotBuiltYet rule in ConsoleUI. */}
          <div className="grid gap-2.5 sm:gap-3 grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
            {/* The event's own currency, not a literal — see the note on the
                Revenue tile below. */}
            <InkStatTile surface="box" label={tr("Revenue")} value={formatPrice(next.revenue, next.currency, { freeLabel: null })} sub={tr("ticket sales")} />
            <InkStatTile surface="box" label={tr("Check-ins")} value={`${next.checkedIn} / ${next.sold}`} sub={tr("opens on the day")} />
            <InkStatTile surface="box" label={tr("Refunds")} value={next.refunds} sub={tr("{n} returned", { n: formatPrice(next.refundValue, next.currency, { freeLabel: null }) })} />
          </div>

          {/* ⚠️ "Open event room" and "Message attendees" both pointed at
              /organizer/rooms and both went with it. They are NOT replaced by a
              link into /chat: talking to attendees is a chat-surface job the
              backend does not do for organisers yet (TODO.md §19.1), and a
              button into a room that answers nobody is worse than no button.
              The primary now matches RealNextUpHero's — the event's own page.

              ⚠️ BOTH ARE `outline` (Gautham, 2026-09-11). "Open event page" was
              a solid terracotta `accent` and was the loudest thing on the panel
              while being the same kind of navigation as the button beside it.
              They are now the one control: brand surface with the page's own
              type, filling green under the pointer — the app-wide hover rule.
              **Do not promote either back to a solid fill.** */}
          <div className="flex gap-2.5 flex-wrap mt-1">
            <Link href={`/event/${next.eventId}`}>
              <ConsoleButton tone="outline">{tr("Open event page")}</ConsoleButton>
            </Link>
            <Link href="/organizer/attendees">
              {/* `outline`, not `onInk` — the onInk tone is a transparent button
                  with LINEN type, which is invisible on the white panel. */}
              <ConsoleButton tone="outline">{tr("Check-in mode")}</ConsoleButton>
            </Link>
          </div>
        </div>

        {/* Right: what is waiting.

            ⚠️ NO RULE ABOVE THIS COLUMN (Gautham, 2026-09-11). It carried a
            `borderTop` that showed only in the stacked layout, so the panel read
            as two boxed halves on a phone and as one panel on a desktop. The
            `pt-5 lg:pt-0` alone is the separation now. **Do not put the border
            back**, and do not add a `borderLeft` for the wide layout either —
            the `lg:pl-6` gap is the whole separation there. */}
        <div className="flex flex-col gap-3 lg:pl-6 pt-5 lg:pt-0">
          {/* ⚠️ "Notifications", NOT "Needs you today" (Gautham, 2026-09-11).
              The column now carries two groups, and unread chats are not chores
              — the older label described only the first half. */}
          <MicroLabel color="var(--brand-green)">{tr("Notifications")}</MicroLabel>
          {todos.map((t) => (
            <WaitingCard key={t.title} href={t.href} Icon={t.Icon} title={t.title} sub={t.sub} />
          ))}
          {todos.length === 0 ? (
            <p className="text-meta" style={{ color: "var(--brand-hint)" }}>
              {tr("Nothing is waiting on you.")}
            </p>
          ) : null}

          {/* ⚠️ A SECOND LABELLED GROUP, not more cards in the first (Gautham,
              2026-09-11). A refund and a message are different kinds of work and
              the organiser triages them separately, so they get their own
              heading rather than being interleaved by count. */}
          <MicroLabel color="var(--brand-green)">{tr("Unread chats")}</MicroLabel>
          {unreadChats.map((c) => (
            <WaitingCard
              key={c.roomId}
              href={`/chat/${c.roomId}?name=${encodeURIComponent(c.title)}`}
              Icon={ChatIcon}
              title={c.title}
              sub={tr(c.count === 1 ? "{n} new message" : "{n} new messages", { n: c.count })}
            />
          ))}
          {unreadChats.length === 0 ? (
            <p className="text-meta" style={{ color: "var(--brand-hint)" }}>
              {tr("No unread messages.")}
            </p>
          ) : null}
        </div>
      </div>
      </InkPanel>
    </div>
  );
}

/**
 * The real-mode hero. Same panel, but built only from what the events endpoint
 * actually returns — no check-ins, no refunds, because neither has a source yet.
 */
function RealNextUpHero({ row }: { row: ConsoleRow }) {
  const tr = useT();
  return (
    // Same band as the dummy-mode hero above — same heading, same white panel on
    // its green border, and no photograph. Only the earnings hero is still `INK`.
    <div className="flex flex-col gap-4">
      <InkPanel tone="paper">
        <div className="flex flex-col gap-4">
          <div>
            {/* ⚠️ NO "in N days" CHIP HERE, and that is deliberate. The dummy
                hero's countdown comes from `overview.next.inDays`; real mode has
                no overview, and a figure this page worked out from the browser's
                own clock is exactly what TODO.md §19.13 says not to ship. */}
            <HeroHeading title={row.title} />
            <p className="text-small mt-1.5" style={{ color: "var(--brand-hint)" }}>
              {tr(row.when)} · {tr(row.whenSub)} · {tr(row.place)}
            </p>
          </div>
          <div className="flex flex-col gap-2 max-w-[420px]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-small" style={{ color: "var(--brand-hint)" }}>{tr("Tickets sold")}</span>
              <span className="text-small font-semibold" style={{ color: "var(--brand-green)" }}>{row.sold} · {row.pct}%</span>
            </div>
            <ProgressBar pct={row.pct} hero />
          </div>
          {/* ⚠️ ONE button, not two. The second was "All events", which pointed at
              this very page while the hero lived on the Dashboard. The table it
              offered is now directly below. `outline` matches the dummy hero's
              pair — see the note there. */}
          <div className="flex gap-2.5 flex-wrap">
            <Link href={`/event/${row.id}`}>
              <ConsoleButton tone="outline">{tr("Open event page")}</ConsoleButton>
            </Link>
          </div>
          <p className="text-meta" style={{ color: "var(--brand-hint)" }}>
            {tr("Check-ins and refunds appear here once the organiser backend serves them — TODO.md §19.")}
          </p>
        </div>
      </InkPanel>
    </div>
  );
}

// ── Notifications ────────────────────────────────────────────────────────────

/**
 * One row of the notifications column — a chore or an unread chat.
 *
 * ⚠️ **BOTH GROUPS RENDER THIS.** They are the same object and must stay the
 * same object; a second copy for the chats is exactly the copy-paste drift the
 * consistency rule in `apps/web/CLAUDE.md` opens with. Anything that needs to
 * differ takes a prop.
 *
 * White cards on the white panel, the same object as the stat tiles beside them
 * — see InkStatTile's `surface="box"`, which is where the border is explained.
 *
 * ⚠️ EVERY COLOUR HERE IS A CLASS, and the card is a `group`. The hover is the
 * app-wide rule — green ground, linen copy — which an inline `style` would
 * silently beat, the trap `BUTTON_TONE` in ConsoleUI writes up at length. It
 * replaced a `brightness(1.25)` filter that worked only because the resting fill
 * was a solid dark green; on white a brightness lift does nothing at all.
 */
function WaitingCard({
  href,
  Icon,
  title,
  sub,
}: {
  href: string;
  Icon: typeof EarningsIcon;
  title: string;
  sub: string;
}) {
  const tr = useT();
  return (
    <Link
      href={href}
      className="group flex items-start gap-3 rounded-lg p-3 text-left border transition-colors bg-[var(--brand-surface)] border-[var(--brand-nav-border)] hover:bg-[var(--brand-green)] hover:border-[var(--brand-green)]"
    >
      {/* A SOLID chip, not a wash — the glyph carries meaning, it is what
          separates a refund from an unpaid booking from a message, and a
          coloured mark on a wash of the same colour is ~2.8:1 and all but gone.
          It INVERTS on hover: the card's ground becomes green, so the chip takes
          linen and the glyph goes green, or a green chip on green would
          disappear. */}
      <span className="flex items-center justify-center w-6 h-6 rounded-lg shrink-0 mt-0.5 transition-colors bg-[var(--brand-green)] text-[var(--brand-on-green)] group-hover:bg-[var(--brand-on-green)] group-hover:text-[var(--brand-green)]">
        <Icon className="w-3.5 h-3.5" />
      </span>
      <span className="flex flex-col gap-1 min-w-0">
        <span className="text-small font-semibold leading-snug transition-colors text-[var(--brand-text)] group-hover:text-[var(--brand-on-green)]">
          {tr(title)}
        </span>
        <span className="text-meta leading-snug transition-colors text-[var(--brand-hint)] group-hover:text-[var(--brand-on-green)]">
          {tr(sub)}
        </span>
      </span>
    </Link>
  );
}

interface Todo {
  title: string;
  sub: string;
  href: string;
  Icon: typeof EarningsIcon;
}

/**
 * Derived from the data on screen, never hardcoded — so an organiser with a
 * clear queue sees an empty column rather than three invented chores.
 *
 * ⚠️ There used to be a third source: unanswered questions in the busiest event
 * room. The Event rooms section went on 2026-09-01 — attendee conversation
 * belongs to the chat surfaces and has no organiser-side backend yet
 * (TODO.md §19.1) — so this reads attendees alone. **Do not put a question item
 * back until something can actually count them.**
 */
function buildTodos(
  tr: Translate,
  attendees: { status: string; name: string; paid: number; currency?: CurrencyCode }[],
): Todo[] {
  const todos: Todo[] = [];

  const refunds = attendees.filter((a) => a.status === "Refund requested");
  if (refunds.length > 0) {
    todos.push({
      title: tr(refunds.length === 1 ? "{n} refund request pending" : "{n} refund requests pending", { n: refunds.length }),
      sub: `${refunds[0].name} · ${formatPrice(refunds[0].paid, refunds[0].currency, { freeLabel: null })}`,
      href: "/organizer/attendees",
      Icon: EarningsIcon,
    });
  }

  const unpaid = attendees.filter((a) => a.status === "Awaiting payment");
  if (unpaid.length > 0) {
    todos.push({
      title: tr(unpaid.length === 1 ? "{n} booking awaiting payment" : "{n} bookings awaiting payment", { n: unpaid.length }),
      sub: tr("Remind them before the seat is held any longer"),
      href: "/organizer/attendees",
      Icon: EditIcon,
    });
  }

  return todos;
}

// ── "Unread chats" ───────────────────────────────────────────────────────────

interface UnreadChat {
  /** Room id, which IS the event id — see `chat-unread-store`. */
  roomId: string;
  title: string;
  count: number;
}

/**
 * The unread map is the navbar chat button's own source, so this group is real
 * in dummy and real mode alike — it does not read `organizerSource.overview()`
 * and does not go blank in real mode the way the figures around it do.
 *
 * ⚠️ **THE COUNT IS THIS SESSION'S, NOT A TRUE UNREAD HISTORY** — the chat
 * backend persists no read state, so `chat-unread-store` only knows what arrived
 * over the socket while the app was open. That is the same thing the navbar's
 * glow has always claimed, which is why this reuses it rather than inventing a
 * second, better-looking number the backend cannot honour (the NotBuiltYet rule
 * in ConsoleUI). **When the backend grows read receipts — TODO.md §19.1 — this
 * is one of the two call sites to move.**
 *
 * A room the organiser does not own still shows, titled generically: they hold a
 * ticket to it, the messages are genuinely unread, and silently dropping them
 * would make this column disagree with the navbar sitting above it.
 */
function buildUnreadChats(
  unreadRooms: Record<string, number>,
  rows: ConsoleRow[],
): UnreadChat[] {
  const titleById = new Map(rows.map((r) => [r.id, r.title]));
  return Object.entries(unreadRooms)
    .filter(([, count]) => count > 0)
    .map(([roomId, count]) => ({
      roomId,
      title: titleById.get(roomId) ?? "Event chat",
      count,
    }))
    .sort((a, b) => b.count - a.count);
}
