'use client'

import { cardDateTime } from '@/lib/card-adapters'
import { useT, type Translate } from '@/lib/i18n'
import { useState, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { isOnlineEvent } from '@eventmind/types'
import { BRAND } from '@/lib/theme'
import { EventShareButton, EventWishlistButton } from './EventActions'
import { CardTagRow, type BadgeType } from './EventBadges'
import { CalendarIcon, ClockIcon, LocationPinIcon } from './EventIcons'

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface CarouselEvent {
  attribution?: { label: string; url: string }
  id: string
  title: string
  date: string
  time: string
  venue: string
  /** "Amsterdam, Netherlands", from `cardPlace()`. Absent for online events. */
  place?: string
  price: string
  /** An organiser's real cover photo (upload or pasted link) when they set
   *  one, else the deterministic picsum placeholder — see `eventImageUrl()`
   *  in `lib/event-media.ts`. Never assume this host is in `next.config.ts`'s
   *  `remotePatterns`; every `<Image>` reading it below is `unoptimized`. */
  imageUrl: string
  badge?: string
  badgeTypes?: BadgeType[]
  startDate?: string
  /** The venue's zone. With `startDate` it lets the card write its date in the reader's language. */
  timeZone?: string
  rating?: number
  reviewCount?: number
  isSoldOut?: boolean
  category: string
  /**
   * Event FORMAT — "In-Person" | "Online" | "Hybrid". Orthogonal to `category`:
   * an online event still carries a real category, so never test this by looking
   * for `category === 'online'`. Use inOnlineRow/inCityRow below.
   */
  eventType?: string
  organiser?: string
}

// Which row(s) an event belongs in. A Hybrid event appears in BOTH — it is
// attendable either way.
//
// The `category === 'online'` fallback is for DB rows written before the format
// split, which carry the default event_type "In-Person" alongside category
// "online". Measured 2026-07-19: 6 such rows in platform_dev.db — deleting the
// fallback drops them out of the Online row entirely. Re-run seed_events.py
// (it wipes and re-inserts), confirm the query below returns 0, then delete both
// fallbacks here and in isOnlineEvent():
//   select count(*) from events
//    where lower(category)='online'
//      and lower(coalesce(event_type,'')) not in ('online','hybrid');
const inOnlineRow = (e: CarouselEvent) =>
  e.eventType ? isOnlineEvent({ event_type: e.eventType }) : e.category === 'online'

const inCityRow = (e: CarouselEvent) =>
  e.eventType ? e.eventType.toLowerCase() !== 'online' : e.category !== 'online'

export interface EventsCarouselProps {
  /** The city row: only events found near `location`. */
  events: CarouselEvent[]
  /** The Online row. Kept apart because it is not tied to a place: merged into `events`,
   *  its hybrid events showed under every city, wherever they were held. */
  onlineEvents: CarouselEvent[]
  location: string
  seeAllHref: string
  /** "View all" target for the Online Events row. Defaults to seeAllHref. */
  onlineSeeAllHref?: string
  isLoading?: boolean
  onBookNow?: (id: string) => void
  /** Optional control rendered in place of the default edit-location button (e.g. <CityPicker variant="icon" />). */
  locationSlot?: ReactNode
  /** Personal recommendations. Their in-person/hybrid ones become a "Suggested for you" tab
   *  after "All" in the city row, their online/hybrid ones the same tab in the Online row
   *  (Gautham, 2026-11-17). A row with none (signed out, or no results) has no such tab. */
  suggestedEvents?: CarouselEvent[]
  /** How far the city row looked, and where to look further. Shown when the city has no events. */
  nearbyKm?: number
  wider?: { km: number; href: string }
  /** Category tabs request a full filtered page instead of filtering the first page locally. */
  onCategoryChange?: (category: string | undefined) => void
  categoryFiltered?: boolean
}

// ─── Brand constants ───────────────────────────────────────────────────────────

const GREEN = BRAND.green
const LINEN = BRAND.surface     // linen-as-background → surface
const ON_GREEN = BRAND.onGreen  // linen-as-text-on-green → stays light-on-green
const BORDER = BRAND.border
const TEXT = BRAND.text
const MUTED = BRAND.hint
// Sold-out button FILL. Deliberately not MUTED: --brand-hint is the brand text
// colour now, so reusing it here would paint a near-black button in light mode.
// A disabled control has to read as gray.
const MUTED_FILL = BRAND.muted
const NAV_BORDER = BRAND.navBorder
// Outline CONTROLS (the filter tabs) — deliberately far darker than BORDER so a
// tab cannot blend into the linen page. Not for cards: see SeeAllTile.
const CONTROL_BORDER = BRAND.controlBorder

// Badge colours/labels + the pill itself now live in ./EventBadges so the cards
// and the /event/[id] hero render an identical tag. Import; do not re-create.

// The card's share / wishlist / tag overlay is hover-revealed. A touch screen
// has no hover, so on a coarse pointer it is simply shown — the desktop
// (fine-pointer) render is untouched. Rendered in place of `opacity-0`.
const TOUCH_REVEAL = 'opacity-0 [@media(pointer:coarse)]:opacity-100'

// THE card grid — 1-up below sm, 2-up to xl, 4-up from xl. Exported so every
// surface that lays out EventCardItems (/dashboard's three list tabs) sits on
// the same columns as home; a card is "the same size" only if its grid is too.
export const CARD_GRID = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5'

// Keyed to CARD_GRID's breakpoints: 1-up below sm (px-4 gutters), 2-up to lg,
// 3-up to xl, 4-up from xl, capped at 311px by the home page's 1400px column.
// Identical string in CategoryGrid — change both together.
const IMAGE_SIZES =
  '(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc(50vw - 34px), (max-width: 1279px) calc(33vw - 46px), (max-width: 1399px) calc(25vw - 39px), 311px'

const FILTER_TABS = ['All', 'This Week', 'Free', 'Music', 'Food']
const SUGGESTED_TAB = 'Suggested for you'
const ONLINE_FILTER_TABS = ['All', 'Free', 'This Week', 'Selling Fast']
const ONLINE_TABS_WITH_SUGGESTED = [ONLINE_FILTER_TABS[0], SUGGESTED_TAB, ...ONLINE_FILTER_TABS.slice(1)]

// ─── Filter tabs ───────────────────────────────────────────────────────────────

// ONE control for both rows (offline + online). They were two copy-pasted
// blocks on one silhouette with a "change both together" note; this is the
// "one control = one component" rule applied, so they cannot drift.
//
// Two renders, split by WIDTH only (Gautham, 2026-12-01; was "below lg or on
// touch → dropdown"):
//   · `sm` (640px) and up — the tab row: `rounded-lg`, 20px semibold, 2px
//     border on BOTH states, green fill when picked. Same silhouette as the
//     card's "View details" CTA and the console's `Tabs` — move the three
//     together (CLAUDE.md, Shape). Six tabs are ~670px, so they fit a tablet.
//   · phones — FilterDropdown: a NATIVE <select> wearing the picked tab's
//     silhouette, placed right of the section title. On a phone the row only
//     fit by scrolling sideways with no hint, so "Music" and "Food" were
//     unreachable. A native select opens the OS picker sheet; `appearance-none`
//     drops the browser arrow so the caret matches the console's
//     `FilterSelect`, and the caret is `pointer-events-none`.
// `hidden sm:block` / `sm:hidden` are built-in screens, so they cannot both
// render at any width.
function FilterTabs({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: readonly string[]
  active: string
  onChange: (tab: string) => void
  /** What the row filters — announced to screen readers, never drawn. */
  label: string
}) {
  const tr = useT();
  // Tablet and laptop: the tab row (Gautham, 2026-12-01: tablets match laptop).
  // Phone: FilterDropdown, rendered in the section header instead.
  return (
    <div className="hidden sm:block px-4 sm:px-6 lg:px-12 mb-5">
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-0.5" role="group" aria-label={tr(label)}>
        {tabs.map((tab) => {
          const on = tab === active
          return (
            <button
              key={tab}
              onClick={() => onChange(tab)}
              aria-pressed={on}
              className="nf-hit flex-none px-4 py-1.5 rounded-lg text-control font-semibold whitespace-nowrap transition-all duration-150"
              style={
                on
                  ? { backgroundColor: GREEN, color: ON_GREEN, border: `2px solid ${GREEN}` }
                  : { backgroundColor: 'transparent', color: TEXT, border: `2px solid ${CONTROL_BORDER}` }
              }
            >
              {tr(tab)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Phone only: FilterTabs as a native select in the tab's silhouette, sitting
 *  right of the section title. `leading-normal` pins the select's line box to
 *  the buttons' 1.5, so it is the same height as a tab. */
function FilterDropdown({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: readonly string[]
  active: string
  onChange: (tab: string) => void
  label: string
}) {
  const tr = useT();
  return (
      <div className="relative inline-flex shrink-0 sm:hidden">
        <select
          aria-label={tr(label)}
          value={active}
          onChange={(e) => onChange(e.target.value)}
          className="nf-input appearance-none pl-3 pr-8 py-1.5 rounded-lg text-control leading-normal font-semibold cursor-pointer focus:outline-none"
          style={{ backgroundColor: GREEN, color: ON_GREEN, border: `2px solid ${GREEN}` }}
        >
          {tabs.map((tab) => (
            <option key={tab} value={tab}>{tr(tab)}</option>
          ))}
        </select>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4"
          style={{ color: ON_GREEN }}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </div>
  )
}

// ─── Skeleton card ─────────────────────────────────────────────────────────────

// Exported so the /event/[id] "Similar events" rail loads with the same
// skeleton the grids use — a second hand-rolled one would drift.
export function SkeletonCard() {
  return (
    <div
      className="rounded-lg overflow-hidden animate-pulse"
      style={{ border: `1px solid ${NAV_BORDER}`, backgroundColor: LINEN }}
    >
      <div className="w-full aspect-video bg-gray-200" />
      <div className="p-4 flex flex-col gap-2.5">
        <div className="h-2.5 bg-gray-200 rounded-full w-16" />
        <div className="h-4 bg-gray-200 rounded-full w-full" />
        <div className="h-4 bg-gray-200 rounded-full w-4/5" />
        <div className="h-3 bg-gray-200 rounded-full w-1/2 mt-1" />
        <div className="h-3 bg-gray-200 rounded-full w-3/5" />
        <div className="flex justify-between mt-3">
          <div className="h-4 bg-gray-200 rounded-full w-20" />
          <div className="h-3 bg-gray-200 rounded-full w-16" />
        </div>
      </div>
    </div>
  )
}

// Share + wishlist controls now live in ./EventActions so the cards and the
// /event/[id] hero share one definition. Import them; do not re-create them.

// ─── Edit location button ─────────────────────────────────────────────────────

function EditLocationButton() {
  const tr = useT();
  const [hovered, setHovered] = useState(false)
  return (
    <span className="relative inline-flex items-center">
      <button
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e) => { e.preventDefault(); e.stopPropagation() }}
        aria-label={tr("Edit location")}
        className="w-7 h-7 rounded-full flex items-center justify-center transition-colors"
        style={{ color: hovered ? GREEN : MUTED }}
      >
        <svg className="w-4 h-4" viewBox="0 -0.5 21 21" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
          <path fillRule="evenodd"
            d="M0,20 L20.616532,20 L20.616532,18.042095 L0,18.042095 L0,20 Z M7.215786,13.147332 L7.215786,10.51395 L13.094591,5.344102 L15.146966,7.493882 L9.903151,13.147332 L7.215786,13.147332 Z M16.244797,2.64513 L18.059052,4.363191 L16.645788,5.787567 L14.756283,3.993147 L16.244797,2.64513 Z M21,4.64513 L16.132437,0 L5.154133,9.687714 L5.154133,15.105237 L10.78657,15.105237 L21,4.64513 Z"
          />
        </svg>
      </button>
      {hovered && (
        <span
          className="absolute left-full ml-2 whitespace-nowrap text-small font-semibold px-3 py-1 rounded-lg z-10"
          style={{ backgroundColor: LINEN, color: GREEN, boxShadow: '0 2px 8px rgba(0,0,0,0.12)' }}
        >
          {tr("Click here to edit location")}
        </span>
      )}
    </span>
  )
}

// ─── Individual event card ─────────────────────────────────────────────────────

/** The CTA every card carries by default — exported so a caller filling the
 *  `action` slot can put a differently-labelled button in the SAME silhouette
 *  (the dashboard's Remove / Manage / Join Chat). Colours are the caller's. */
export const CARD_CTA = 'nf-btn-sm shrink-0 px-4 py-1.5 rounded-lg text-control font-bold transition-all duration-150 active:scale-[0.98]'

// `date` and `time` arrive in English, often from the server; the card rewrites
// them in the language picked in the navbar.
function cardWhen(tr: Translate, event: CarouselEvent) {
  return event.startDate && event.timeZone
    ? cardDateTime(event.startDate, event.timeZone, tr.locale('en-IN'))
    : event
}

/** The amount inside "From €20" is composed, so only the sentence is translated.
 *  "Check OpenAgenda" is no longer produced, but wishlists saved earlier hold it. */
export const priceText = (tr: Translate, price: string) =>
  price.startsWith('From ') ? tr('From {price}', { price: price.slice(5) })
    : price.startsWith('Check ') ? tr('Check {name}', { name: tr(price.slice(6)) }) : tr(price)

/**
 * THE event card — home, /explore, the /event/[id] rail AND /dashboard's three
 * list tabs (Gautham, 2026-09-11: "just like how the event card is shown …
 * except the contents and the images"). The three optional slots are how a
 * dashboard tab changes the contents without forking the card; leave them all
 * out and it renders byte-identically to what home shows.
 *
 *   media  — what fills the picture. Default: the photo with the share /
 *            wishlist / tag overlays. A ticket puts its QR code here.
 *   lines  — extra rows between the date row and the price row: a ticket
 *            number and seat, an organiser's "Draft" status.
 *   action — the control beside the price. Default: "View details". Build a
 *            replacement on `CARD_CTA` so it is the same size.
 *   href   — where the whole card goes. Default: /event/{id}.
 *
 * ⚠️ A replacement `action` sits INSIDE the <Link>, so it must
 * `preventDefault()` + `stopPropagation()` like the default one does, or its
 * click also opens the event.
 */
function CreditedCard({ credit, children }: { credit?: CarouselEvent['attribution']; children: ReactNode }) {
  if (!credit) return <>{children}</>;
  return <div className="min-w-0 flex flex-col gap-1 pb-1">
    {children}
    <a href={credit.url} target="_blank" rel="noopener noreferrer" className="text-sm leading-6 underline text-[var(--brand-hint)]">{credit.label}</a>
  </div>;
}

export function EventCardItem({
  event,
  onBookNow,
  media,
  lines,
  action,
  href,
}: {
  event: CarouselEvent
  onBookNow?: (id: string) => void
  media?: ReactNode
  lines?: ReactNode
  action?: ReactNode
  href?: string
}) {
  const tr = useT();
  const { date, time } = cardWhen(tr, event)
  const [hovered, setHovered] = useState(false)
  // Sold-out is signalled by the greyed image + "Sold Out" button, not a pill.
  const activeBadges = (event.badgeTypes ?? []).filter(t => t !== 'sold-out')
  const priceFg = event.isSoldOut ? MUTED : GREEN

  return (
    <CreditedCard credit={event.attribution}>
    <Link
      href={href ?? `/event/${event.id}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative rounded-lg overflow-hidden flex flex-col"
      style={{
        backgroundColor: LINEN,
        boxShadow: hovered ? '0 12px 28px rgba(0,0,0,0.15)' : '0 1px 4px rgba(0,0,0,0.06)',
        border: hovered ? `2px solid ${GREEN}` : '2px solid transparent',
        transform: hovered ? 'translateY(-6px)' : 'translateY(0)',
        transition: 'transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease',
      }}
    >
      {/* Image — or whatever the caller put in the picture slot, at the same
          aspect so the card keeps its height. */}
      <div className={['relative w-full aspect-[2/1] sm:aspect-video overflow-hidden', event.isSoldOut ? 'grayscale opacity-60' : ''].join(' ')}>
        {media ?? (
          <>
            <Image
              src={event.imageUrl}
              alt={event.title}
              fill
              unoptimized
              className="object-cover"
              sizes={IMAGE_SIZES}
            />
            <div className={`absolute top-2 left-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : TOUCH_REVEAL}`}><EventShareButton item={event} /></div>
            <div className={`absolute top-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : TOUCH_REVEAL}`}><EventWishlistButton item={event} /></div>
            {/* Category left, status tags right — the same pairing /event/[id] uses,
                so a card and the page it opens read as the same event. A sold-out
                card keeps its category but drops the status pills (sold-out is
                signalled by the greyed image + the "Sold Out" button instead). */}
            <CardTagRow
              category={event.category}
              types={event.isSoldOut ? undefined : activeBadges}
              className={`absolute bottom-2 left-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : TOUCH_REVEAL}`}
            />
          </>
        )}
      </div>

      {/* Card body */}
      <div className="px-4 pt-3.5 pb-4 flex flex-col gap-1.5 flex-1">

        {/* Title */}
        <h3 className="text-title font-bold leading-snug line-clamp-2" style={{ color: TEXT }}>
          {event.title}
        </h3>

        {event.eventType === "Hybrid" && (
          <p className="text-meta font-semibold" style={{ color: TEXT }}>
            {tr("Hybrid")} · {tr("Online")} + {tr("In-Person")}
          </p>
        )}
        {event.eventType === "Online" && <p className="text-meta font-semibold" style={{ color: TEXT }}>{tr("Online")}</p>}

        {/* Date + time. Each glyph is bound tight to its own label (gap-[3px]) and the
            pairs are spaced apart (gap-3.5), so the row reads as two fields
            rather than four evenly-spaced things. */}
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="flex items-center gap-[3px] shrink-0">
            <CalendarIcon color={TEXT} />
            <span className="text-body" style={{ color: TEXT }}>
              {date}
            </span>
          </span>
          <span className="flex items-center gap-[3px] shrink-0">
            <ClockIcon color={TEXT} />
            <span className="text-body" style={{ color: TEXT }}>
              {time}
            </span>
          </span>
        </div>

        {/* The place has its own row: beside the date there was only room for a clipped
            venue. City first, so a long venue name is what gets cut, never the city. */}
        {(event.place || event.venue) && (
          <div className="flex items-start gap-[3px] min-w-0">
            <span className="shrink-0 mt-[0.2em]"><LocationPinIcon color={TEXT} /></span>
            <span className="text-body line-clamp-2 min-w-0 break-words" style={{ color: TEXT }}>
              {[event.place?.split(', ').map((part) => tr(part)).join(', '), tr(event.venue)].filter(Boolean).join(' · ')}
            </span>
          </div>
        )}

        {lines}

        {/* Price (left) + View details button (right) */}
        <div className="flex items-center justify-between mt-auto pt-1.5 gap-2 max-sm:flex-wrap">
          <span style={{ color: priceFg }}>
            {event.isSoldOut ? (
              <span className="text-title font-bold">{tr("Sold Out")}</span>
            ) : event.price.includes('onwards') ? (
              <>
                <span className="text-title font-bold">{event.price.replace(' onwards', '')}</span>
                <span className="text-body font-normal"> {tr("onwards")}</span>
              </>
            ) : (
              <span className="text-title font-bold">{priceText(tr, event.price)}</span>
            )}
          </span>
          {action ?? (
            <button
              onClick={onBookNow && ((e) => { e.preventDefault(); e.stopPropagation(); onBookNow(event.id) })}
              aria-label={tr("View details for {title}", { title: event.title })}
              disabled={event.isSoldOut}
              className={CARD_CTA}
              style={{
                backgroundColor: event.isSoldOut ? MUTED_FILL : GREEN,
                color: ON_GREEN,
                cursor: event.isSoldOut ? 'not-allowed' : 'pointer',
              }}
            >
              {event.isSoldOut ? tr("Sold Out") : tr("View details")}
            </button>
          )}
        </div>
      </div>
    </Link>
    </CreditedCard>
  )
}

// ─── Online event card (kept separate for future experimentation) ──────────────

function OnlineEventCard({
  event,
  onBookNow,
}: {
  event: CarouselEvent
  onBookNow?: (id: string) => void
}) {
  const tr = useT();
  const { date, time } = cardWhen(tr, event)
  const [hovered, setHovered] = useState(false)
  // Sold-out is signalled by the greyed image + "Sold Out" button, not a pill.
  const activeBadges = (event.badgeTypes ?? []).filter(t => t !== 'sold-out')
  const priceFg = event.isSoldOut ? MUTED : GREEN

  return (
    <CreditedCard credit={event.attribution}>
    <Link
      href={`/event/${event.id}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative rounded-lg overflow-hidden flex flex-col"
      style={{
        backgroundColor: LINEN,
        boxShadow: hovered ? '0 12px 28px rgba(0,0,0,0.15)' : '0 1px 4px rgba(0,0,0,0.06)',
        border: hovered ? `2px solid ${GREEN}` : '2px solid transparent',
        transform: hovered ? 'translateY(-6px)' : 'translateY(0)',
        transition: 'transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease',
      }}
    >
      {/* Image */}
      <div className={['relative w-full aspect-[2/1] sm:aspect-video overflow-hidden', event.isSoldOut ? 'grayscale opacity-60' : ''].join(' ')}>
        <Image
          src={event.imageUrl}
          alt={event.title}
          fill
          unoptimized
          className="object-cover"
          sizes={IMAGE_SIZES}
          style={{ transform: hovered ? 'scale(1.05)' : 'scale(1)', transition: 'transform 0.3s ease' }}
        />
        <div className={`absolute top-2 left-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : TOUCH_REVEAL}`}><EventShareButton item={event} /></div>
        <div className={`absolute top-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : TOUCH_REVEAL}`}><EventWishlistButton item={event} /></div>
        {/* Category left, status tags right — the same pairing /event/[id] uses,
            so a card and the page it opens read as the same event. A sold-out
            card keeps its category but drops the status pills (sold-out is
            signalled by the greyed image + the "Sold Out" button instead). */}
        <CardTagRow
          category={event.category}
          types={event.isSoldOut ? undefined : activeBadges}
          className={`absolute bottom-2 left-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : TOUCH_REVEAL}`}
        />
      </div>

      {/* Card body */}
      <div className="p-3 flex flex-col gap-1.5 flex-1">

        {/* Title */}
        <h3 className="text-title font-bold leading-snug line-clamp-2" style={{ color: TEXT }}>
          {event.title}
        </h3>

        {/* Date, time + venue in one row — same glyph/label pairing as EventCardItem */}
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="flex items-center gap-[3px] shrink-0">
            <CalendarIcon color={TEXT} />
            <span className="text-body" style={{ color: TEXT }}>
              {date}
            </span>
          </span>
          <span className="flex items-center gap-[3px] shrink-0">
            <ClockIcon color={TEXT} />
            <span className="text-body" style={{ color: TEXT }}>
              {time}
            </span>
          </span>
          {event.venue && (
            <span className="flex items-center gap-[3px] min-w-0 flex-1">
              <VideoCallIcon color={TEXT} />
              <span className="text-body truncate min-w-0" style={{ color: TEXT }}>
                {tr(event.venue)}
              </span>
            </span>
          )}
        </div>

        {/* Price (left) + View details button (right) */}
        <div className="flex items-center justify-between mt-auto pt-1.5 gap-2 max-sm:flex-wrap">
          <span style={{ color: priceFg }}>
            {event.isSoldOut ? (
              <span className="text-title font-bold">{tr("Sold Out")}</span>
            ) : event.price.includes('onwards') ? (
              <>
                <span className="text-title font-bold">{event.price.replace(' onwards', '')}</span>
                <span className="text-body font-normal"> {tr("onwards")}</span>
              </>
            ) : (
              <span className="text-title font-bold">{priceText(tr, event.price)}</span>
            )}
          </span>
          <button
            onClick={onBookNow && ((e) => { e.preventDefault(); e.stopPropagation(); onBookNow(event.id) })}
            aria-label={tr("View details for {title}", { title: event.title })}
            disabled={event.isSoldOut}
            className="nf-btn-sm shrink-0 px-4 py-1.5 rounded-lg text-control font-bold transition-all duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: event.isSoldOut ? MUTED_FILL : GREEN,
              color: ON_GREEN,
              cursor: event.isSoldOut ? 'not-allowed' : 'pointer',
            }}
          >
            {event.isSoldOut ? tr("Sold Out") : tr("View details")}
          </button>
        </div>
      </div>
    </Link>
    </CreditedCard>
  )
}

// ─── Online events row ─────────────────────────────────────────────────────────

function OnlineEventsRow({
  events,
  seeAllHref,
  onBookNow,
  isLoading = false,
  suggestedEvents,
}: {
  events: CarouselEvent[]
  seeAllHref: string
  onBookNow?: (id: string) => void
  isLoading?: boolean
  suggestedEvents?: CarouselEvent[]
}) {
  const tr = useT();
  const [pickedTab, setActiveTab] = useState('All')
  const onlineEvents = events.filter(inOnlineRow)
  const suggestedOnline = (suggestedEvents ?? []).filter(inOnlineRow)
  const tabs = suggestedOnline.length > 0 ? ONLINE_TABS_WITH_SUGGESTED : ONLINE_FILTER_TABS
  // Same derived fallback as the city row: a vanished tab drops back to "All".
  const activeTab = tabs.includes(pickedTab) ? pickedTab : 'All'

  const filteredOnline: CarouselEvent[] = (() => {
    if (activeTab === 'All') return onlineEvents
    if (activeTab === SUGGESTED_TAB) return suggestedOnline
    if (activeTab === 'Free')
      return onlineEvents.filter((e) => e.price === 'Free')
    if (activeTab === 'This Week')
      return onlineEvents.filter((e) => e.badgeTypes?.includes('this-week'))
    if (activeTab === 'Selling Fast')
      return onlineEvents.filter((e) => e.badgeTypes?.includes('selling-fast'))
    return onlineEvents
  })()

  const showSeeAll = onlineEvents.length > GRID_LIMIT
  const visibleOnlineEvents = showSeeAll ? filteredOnline.slice(0, GRID_LIMIT - 1) : filteredOnline

  return (
    <section aria-label={tr("Online Events")} className="pb-6 lg:pb-10">
      {/* Header */}
      <div className="flex items-center justify-between max-sm:gap-3 px-4 sm:px-6 lg:px-12 mb-4">
        <h2 className="text-section font-extrabold tracking-[-0.5px]" style={{ color: TEXT }}>
          {tr("Online Events")}
        </h2>
        <FilterDropdown tabs={tabs} active={activeTab} onChange={setActiveTab} label={tr("Filter online events")} />
        <Link
          href={seeAllHref}
          aria-label={tr("View all online events")}
          className="nf-hit hidden sm:flex items-center gap-1.5 text-body font-semibold transition-opacity hover:opacity-70"
          style={{ color: GREEN }}
        >
          {tr("View all")}
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
          </svg>
        </Link>
      </div>

      {/* Filter tabs — tab row from sm; phones get FilterDropdown in the header */}
      <FilterTabs tabs={tabs} active={activeTab} onChange={setActiveTab} label={tr("Filter online events")} />

      <div className="px-4 sm:px-6 lg:px-12 pb-3">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {Array.from({ length: GRID_LIMIT }).map((_, i) => (
              <div key={i} className={lgTrim(true, i, GRID_LIMIT)}><SkeletonCard /></div>
            ))}
          </div>
        ) : onlineEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-9 lg:py-14 gap-3" style={{ color: MUTED }}>
            <VideoCallIcon color={MUTED} />
            <p className="text-body">{tr("No online events right now. Check back soon.")}</p>
          </div>
        ) : filteredOnline.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-9 lg:py-14 gap-3" style={{ color: MUTED }}>
            <VideoCallIcon color={MUTED} />
            <p className="text-body">{tr("No online events in this category yet.")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {visibleOnlineEvents.map((event, i) => (
              <div key={event.id} className={lgTrim(showSeeAll, i, visibleOnlineEvents.length)}>
                <OnlineEventCard event={event} onBookNow={onBookNow} />
              </div>
            ))}
            {showSeeAll && <SeeAllTile events={onlineEvents} href={seeAllHref} />}
          </div>
        )}
      </div>
    </section>
  )
}

// ─── "See All" grid tile ───────────────────────────────────────────────────────

function SeeAllTile({ events, href }: { events: CarouselEvent[]; href: string }) {
  const tr = useT();
  const [hovered, setHovered] = useState(false)
  const previews = events.slice(0, 4)
  const placeholders = Math.max(0, 4 - previews.length)

  const tileBg = hovered ? GREEN : LINEN
  const labelFg = hovered ? ON_GREEN : TEXT
  const subFg = hovered ? 'rgba(242,239,234,0.8)' : MUTED

  return (
    <Link
      href={href}
      aria-label={tr("View all events")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="rounded-lg flex flex-col items-center justify-center gap-4 lg:gap-5"
      style={{
        backgroundColor: tileBg,
        // Borderless at rest, exactly like EventCardItem — this tile IS a card in
        // the same grid, so an outline of its own made it read as a different kind
        // of thing. The 2px transparent border holds the space the green hover
        // border will occupy, so the tile never resizes on hover.
        border: hovered ? `2px solid ${GREEN}` : '2px solid transparent',
        minHeight: 240,
        boxShadow: hovered ? '0 12px 28px rgba(0,0,0,0.15)' : '0 1px 4px rgba(0,0,0,0.06)',
        transform: hovered ? 'translateY(-6px)' : 'translateY(0)',
        transition: 'transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease, background-color 0.15s ease',
      }}
    >
      {/* 2×2 preview grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: 136, height: 136 }}>
        {previews.map((e, i) => (
          <div key={i} className="relative rounded-lg overflow-hidden" style={{ backgroundColor: BORDER }}>
            <Image src={e.imageUrl} alt="" fill unoptimized className="object-cover" sizes="65px" />
          </div>
        ))}
        {Array.from({ length: placeholders }).map((_, i) => (
          <div key={`ph-${i}`} className="rounded-lg"
            style={{ backgroundColor: hovered ? 'rgba(242,239,234,0.2)' : BORDER }} />
        ))}
      </div>

      {/* Label — uses the same card-title role as event cards
          and date/venue line (text-body) so they stay in sync when those change.
          ⚠️ FeatureBand's tiles copy the same title/body pair for the same reason (they
          sit on this page too) — move those with these. */}
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="text-title font-bold" style={{ color: labelFg, transition: 'color 0.15s ease' }}>
          {tr("View all")}
        </span>
        <span className="text-body flex items-center gap-1"
          style={{ color: labelFg, transition: 'color 0.15s ease' }}>
          {tr("Browse all events")}
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
          </svg>
        </span>
      </div>
    </Link>
  )
}

// ─── Icons ─────────────────────────────────────────────────────────────────────

function StarIcon({ color = '#F59E0B' }: { color?: string }) {
  return (
    <svg className="w-3 h-3" style={{ color }} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2Z" />
    </svg>
  )
}

function VideoCallIcon({ color = TEXT }: { color?: string }) {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill={color}>
      <path d="M4.5 4.5a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h8.25a3 3 0 0 0 3-3v-9a3 3 0 0 0-3-3H4.5ZM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06Z" />
    </svg>
  )
}

// ─── Main component ────────────────────────────────────────────────────────────

const GRID_LIMIT = 4 // max cells before the See All tile takes the last slot (keeps grid to one row at XL)

/**
 * The grid is 3-up between lg and xl, so the four cells that make one row at xl
 * would leave an orphan on a second row there. When the last cell is the See All
 * tile (or a skeleton row), drop the cell before it at lg–xl: the row reads as two
 * cards + See All. `contents` keeps the card a direct grid child at every other
 * width, where the wrapper does not exist as far as layout is concerned.
 */
function lgTrim(trailingTile: boolean, i: number, count: number) {
  return trailingTile && i === count - 1 ? 'contents lg:max-xl:hidden' : 'contents'
}

export function EventsCarousel({
  events,
  onlineEvents,
  location,
  seeAllHref,
  onlineSeeAllHref,
  isLoading = false,
  onBookNow,
  locationSlot,
  suggestedEvents,
  nearbyKm,
  wider,
  onCategoryChange,
  categoryFiltered = false,
}: EventsCarouselProps) {
  const tr = useT();
  const [pickedTab, setActiveTab] = useState('All')

  const offlineEvents = events.filter(inCityRow)
  const suggested = (suggestedEvents ?? []).filter(inCityRow)
  const tabs = suggested.length > 0
    ? [FILTER_TABS[0], SUGGESTED_TAB, ...FILTER_TABS.slice(1)]
    : FILTER_TABS
  // Derived, not reset in an effect: if the picked tab disappears (sign-out, a
  // city change that empties the suggestions) the row falls back to "All".
  const activeTab = tabs.includes(pickedTab) ? pickedTab : 'All'
  function selectTab(tab: string) {
    setActiveTab(tab)
    onCategoryChange?.(tab === 'Music' ? 'Music' : tab === 'Food' ? 'Food & Drink' : undefined)
  }

  const filteredEvents: CarouselEvent[] = (() => {
    if (activeTab === 'All') return offlineEvents
    if (activeTab === SUGGESTED_TAB) return suggested
    if (activeTab === 'Free')
      return offlineEvents.filter((e) => e.price === 'Free')
    if (activeTab === 'This Week')
      return offlineEvents.filter((e) => e.badgeTypes?.includes('this-week'))
    if (categoryFiltered) return offlineEvents
    const wanted = activeTab === 'Food' ? 'food & drink' : activeTab.toLowerCase()
    return offlineEvents.filter((e) => e.category.toLowerCase() === wanted)
  })()

  // When there are more events than the grid limit, show 7 cards + See All tile = 8 cells.
  const showSeeAll = offlineEvents.length > GRID_LIMIT
  const visibleEvents = showSeeAll
    ? filteredEvents.slice(0, GRID_LIMIT - 1)
    : filteredEvents

  return (
    <section aria-label={tr("Happening in {location}", { location })} className="py-5 lg:py-8">

      {/* ── Section header ── */}
      <div className="flex items-center justify-between max-sm:gap-3 px-4 sm:px-6 lg:px-12 mb-5">
        <div className="flex min-w-0 items-center">
          <h2 className={`text-section font-extrabold tracking-[-0.5px] ${locationSlot ? "mr-[0.25em]" : ""}`} style={{ color: TEXT }}>
            {tr("Happening in")}{" "}
            {/* With a locationSlot the picker's own trigger prints the city (so the name
                opens it too); without one the name is plain text beside EditLocationButton. */}
            {!locationSlot && (
              <span className="underline decoration-[3px] underline-offset-[6px]" style={{ color: GREEN, textDecorationColor: GREEN }}>{location}</span>
            )}
          </h2>
          {/* The picker is a sibling of the heading, not inside it: its dropdown
              would otherwise inherit the heading's large extrabold type. The city
              name above keeps the title style; the control and menu stay ordinary. */}
          <span className="text-section relative inline-flex items-center font-extrabold" style={{ color: GREEN }}>
            {locationSlot ?? <EditLocationButton />}
          </span>
        </div>
        <Link
          href={seeAllHref}
          aria-label={tr("View all events in {location}", { location })}
          className="nf-hit hidden sm:flex items-center gap-1.5 text-body font-semibold transition-opacity hover:opacity-70"
          style={{ color: GREEN }}
        >
          {tr("View all")}
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
          </svg>
        </Link>
        <FilterDropdown tabs={tabs} active={activeTab} onChange={selectTab} label={tr("Filter events in {location}", { location })} />
      </div>

      {/* ── Filter tabs — tab row from sm; phones get FilterDropdown in the
          header above ── */}
      <FilterTabs tabs={tabs} active={activeTab} onChange={selectTab} label={tr("Filter events in {location}", { location })} />

      {/* ── Event grid ── */}
      <div className="px-4 sm:px-6 lg:px-12 pb-5 lg:pb-8">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {Array.from({ length: GRID_LIMIT }).map((_, i) => (
              <div key={i} className={lgTrim(true, i, GRID_LIMIT)}><SkeletonCard /></div>
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-9 lg:py-14 gap-3" style={{ color: MUTED }}>
            <svg className="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} role="img" aria-label={tr("Sad face")}>
              <circle cx="12" cy="12" r="9" />
              <circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" />
              <circle cx="15" cy="10" r="1" fill="currentColor" stroke="none" />
              <path strokeLinecap="round" d="M8.5 16c.9-1.2 2.1-1.8 3.5-1.8s2.6.6 3.5 1.8" />
            </svg>
            <p className="text-body">
              {offlineEvents.length === 0 && nearbyKm ? tr("No events within {nearbyKm} km of {location} yet.", { nearbyKm, location }) : tr("No events in this category yet.")}
            </p>
            {offlineEvents.length === 0 && wider && (
              <Link href={wider.href} className="nf-hit text-body font-semibold underline underline-offset-4" style={{ color: GREEN }}>
                {tr("Search within {km} km", { km: wider.km })}
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {visibleEvents.map((event, i) => (
              <div key={event.id} className={lgTrim(showSeeAll, i, visibleEvents.length)}>
                <EventCardItem event={event} onBookNow={onBookNow} />
              </div>
            ))}
            {showSeeAll && <SeeAllTile events={events} href={seeAllHref} />}
          </div>
        )}
      </div>

      <OnlineEventsRow events={onlineEvents} seeAllHref={onlineSeeAllHref ?? seeAllHref} onBookNow={onBookNow} isLoading={isLoading} suggestedEvents={suggestedEvents} />
    </section>
  )
}
