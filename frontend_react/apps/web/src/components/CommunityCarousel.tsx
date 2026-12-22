'use client'

// ⚠️⚠️ PARKED 2026-08-14 (MVP) — DO NOT DELETE THIS FILE OR ANY EXPORT IN IT. ⚠️⚠️
//
// Communities were cut from the MVP and deferred to Phase 2. This file is the
// one piece of the feature whose live importers were BOTH commented out
// (app/home-client.tsx and app/explore/explore-client.tsx), so tooling will report `CommunityCarousel`
// and `CommunityCardItem` as unreferenced. They are parked, not dead.
//
// The only live import left is `CommunityItem` (a type) in lib/card-adapters.ts,
// so an "unused export" sweep would happily gut everything else here while the
// file still appears to be in use. Don't let it.
//
// Every other community file is safe by construction — app/community/[slug]/*
// still imports them and still type-checks; only their ROUTE is redirected.
//
// Restore checklist: TODO.md §12. Full state: STATUS.md, top section.

import { useState, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { BRAND } from '@/lib/theme'
import { LocationPinIcon } from './EventIcons'
import { CardTagRow, type BadgeType } from './EventBadges'
import { EventShareButton, EventWishlistButton } from './EventActions'

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface CommunityItem {
  slug?: string;
  id: string
  title: string
  date: string
  time: string
  venue: string
  price: string
  memberCount: string
  imageUrl: string
  badge?: string
  /** Communities carry ONE status tag; events carry an array (`badgeTypes`). */
  badgeType?: BadgeType
  isSoldOut?: boolean
  category: string
  organiser?: string
  logoUrl?: string
}

export interface CommunityCarouselProps {
  communities: CommunityItem[]
  location: string
  seeAllHref: string
  /** "View all" target for the Online Communities row. Defaults to seeAllHref. */
  onlineSeeAllHref?: string
  isLoading?: boolean
  onJoin?: (id: string) => void
  locationSlot?: ReactNode
}

// ─── Brand constants ───────────────────────────────────────────────────────────

const GREEN = BRAND.green
const LINEN = BRAND.surface     // linen-as-background → surface
const ON_GREEN = BRAND.onGreen  // linen-as-text-on-green → stays light-on-green
const BORDER = BRAND.border
const TEXT = BRAND.text
const MUTED = BRAND.hint
// Sold-out/full button FILL — see the matching note in EventsCarousel.tsx.
const MUTED_FILL = BRAND.muted
const NAV_BORDER = BRAND.navBorder
// Outline CONTROLS (the filter tabs) — see the matching note in EventsCarousel.tsx.
const CONTROL_BORDER = BRAND.controlBorder

// Status tags, the share control and the wishlist control all come from the
// shared components now (./EventBadges, ./EventActions) — this file used to keep
// its own stale copies, which is how communities ended up looking nothing like
// events. Do not re-add a local BADGE_CONFIG, ShareButton or HeartButton here.

const FILTER_TABS = ['All', 'Recommended', 'Tech', 'Arts', 'Sports', 'Food']
const ONLINE_FILTER_TABS = ['All', 'Recommended', 'Free', 'This Week', 'Selling Fast']

// ─── Sample data ───────────────────────────────────────────────────────────────

export const SAMPLE_COMMUNITIES: CommunityItem[] = [
  {
    id: 'com-001',
    title: 'ReactKerala — Frontend Developers Meetup',
    date: 'Sat, 14 Jun',
    time: '5:00 PM',
    venue: 'Technopark Phase I, Trivandrum',
    organiser: 'ReactKerala Core Team',
    price: 'Free',
    memberCount: '2.3k',
    imageUrl: 'https://picsum.photos/seed/com001/800/450',
    badge: 'Free',
    badgeType: 'free',
    category: 'tech',
  },
  {
    id: 'com-002',
    title: 'TVM Photography Club — Weekend Shoots',
    date: 'Sun, 15 Jun',
    time: '6:30 AM',
    venue: 'Shanghumugham Beach, Trivandrum',
    organiser: 'TVM Photo Circle',
    price: '₹199/month onwards',
    memberCount: '870',
    imageUrl: 'https://picsum.photos/seed/com002/800/450',
    badge: 'Selling Fast',
    badgeType: 'selling-fast',
    category: 'arts',
  },
  {
    id: 'com-003',
    title: 'Kerala Running Club — Sunday Long Run',
    date: 'Sun, 15 Jun',
    time: '5:30 AM',
    venue: 'Vellayambalam Ground, Trivandrum',
    organiser: 'Kerala Runners Network',
    price: 'Free',
    memberCount: '1.1k',
    imageUrl: 'https://picsum.photos/seed/com003/800/450',
    badge: 'Today',
    badgeType: 'today',
    category: 'sports',
  },
  {
    id: 'com-004',
    title: 'Trivandrum Foodies — Street Food Walks',
    date: 'Sat, 14 Jun',
    time: '7:00 PM',
    venue: 'East Fort, Trivandrum',
    organiser: 'Trivandrum Food Collective',
    price: 'Free',
    memberCount: '3.8k',
    imageUrl: 'https://picsum.photos/seed/com004/800/450',
    badge: 'Free',
    badgeType: 'free',
    category: 'food',
  },
  {
    id: 'com-005',
    title: 'Kerala Blockchain & Web3 Network',
    date: 'Fri, 13 Jun',
    time: '7:00 PM',
    venue: 'IIM Kozhikode TVM Campus',
    organiser: 'Web3Kerala',
    price: '₹499/year onwards',
    memberCount: '540',
    imageUrl: 'https://picsum.photos/seed/com005/800/450',
    badge: 'Sold Out',
    badgeType: 'sold-out',
    isSoldOut: true,
    category: 'tech',
  },
  {
    id: 'com-006',
    title: 'Trivandrum Book Club — Monthly Reads',
    date: 'Sat, 14 Jun',
    time: '4:00 PM',
    venue: 'British Library, Trivandrum',
    organiser: 'TVM Readers Circle',
    price: 'Free',
    memberCount: '620',
    imageUrl: 'https://picsum.photos/seed/com006/800/450',
    category: 'arts',
  },
  {
    id: 'com-007',
    title: 'CrossFit TVM — Open Box Saturday',
    date: 'Sat, 14 Jun',
    time: '7:00 AM',
    venue: 'Pettah, Trivandrum',
    organiser: 'CrossFit Trivandrum',
    price: '₹799/month onwards',
    memberCount: '310',
    imageUrl: 'https://picsum.photos/seed/com007/800/450',
    badge: 'Selling Fast',
    badgeType: 'selling-fast',
    category: 'sports',
  },
  {
    id: 'com-008',
    title: 'Kerala Startup Founders Network',
    date: 'Sun, 15 Jun',
    time: '10:00 AM',
    venue: 'Kerala Startup Mission HQ, Kazhakuttam',
    organiser: 'KSUM Community',
    price: 'Free',
    memberCount: '4.2k',
    imageUrl: 'https://picsum.photos/seed/com008/800/450',
    badge: 'Free',
    badgeType: 'free',
    category: 'tech',
  },
  {
    id: 'com-009',
    title: 'TVM Cyclists Guild — Early Morning Rides',
    date: 'Sun, 15 Jun',
    time: '5:00 AM',
    venue: 'Kanakakunnu Palace, Trivandrum',
    organiser: 'TVM Cyclists',
    price: 'Free',
    memberCount: '780',
    imageUrl: 'https://picsum.photos/seed/com009/800/450',
    badge: 'Today',
    badgeType: 'today',
    category: 'sports',
  },
  {
    id: 'com-010',
    title: 'Carnatic Musicians Collective Kerala',
    date: 'Sat, 14 Jun',
    time: '5:00 PM',
    venue: 'Tagore Theatre, Trivandrum',
    organiser: 'Kerala Sangeetha Circle',
    price: 'Free',
    memberCount: '1.5k',
    imageUrl: 'https://picsum.photos/seed/com010/800/450',
    badge: 'Free',
    badgeType: 'free',
    category: 'arts',
  },
  // ── Online communities ──
  {
    id: 'com-011',
    title: 'Kerala Python & Data Science Community',
    date: 'Sat, 14 Jun',
    time: '7:00 PM',
    venue: 'Online (Discord)',
    organiser: 'PyKerala',
    price: 'Free',
    memberCount: '6.1k',
    imageUrl: 'https://picsum.photos/seed/com011/800/450',
    badge: 'Free',
    badgeType: 'free',
    category: 'online',
  },
  {
    id: 'com-012',
    title: 'Kerala Indie Game Developers',
    date: 'Sun, 15 Jun',
    time: '8:00 PM',
    venue: 'Online (Discord)',
    organiser: 'IndieDevKerala',
    price: 'Free',
    memberCount: '2.9k',
    imageUrl: 'https://picsum.photos/seed/com012/800/450',
    badge: 'Selling Fast',
    badgeType: 'selling-fast',
    category: 'online',
  },
  {
    id: 'com-013',
    title: 'Malayalam Creative Writers Circle',
    date: 'Sat, 14 Jun',
    time: '6:00 PM',
    venue: 'Online (Zoom)',
    organiser: 'KeralaWrites',
    price: 'Free',
    memberCount: '1.4k',
    imageUrl: 'https://picsum.photos/seed/com013/800/450',
    badge: 'Today',
    badgeType: 'today',
    category: 'online',
  },
  {
    id: 'com-014',
    title: 'South Indian Food Science & Culture Network',
    date: 'Sun, 15 Jun',
    time: '4:00 PM',
    venue: 'Online (Google Meet)',
    organiser: 'Food Science Kerala',
    price: '₹299/month onwards',
    memberCount: '980',
    imageUrl: 'https://picsum.photos/seed/com014/800/450',
    badge: 'Selling Fast',
    badgeType: 'selling-fast',
    category: 'online',
  },
  {
    id: 'com-015',
    title: 'Kerala UX & Product Design Guild',
    date: 'Sat, 14 Jun',
    time: '5:00 PM',
    venue: 'Online (Figma Community)',
    organiser: 'DesignKerala',
    price: 'Free',
    memberCount: '3.3k',
    imageUrl: 'https://picsum.photos/seed/com015/800/450',
    badge: 'Free',
    badgeType: 'free',
    category: 'online',
  },
]

// ─── Skeleton card ─────────────────────────────────────────────────────────────

function SkeletonCard() {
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

// ─── Share + wishlist controls ────────────────────────────────────────────────

// Deleted — both now come from ./EventActions with kind="community", so a
// community card's controls are the same components the event cards render.
// The old local ShareButton here was also a dead stub (it did nothing on click);
// the shared one actually shares.

// ─── Edit location button ─────────────────────────────────────────────────────

function EditLocationButton() {
  const [hovered, setHovered] = useState(false)
  return (
    <span className="relative inline-flex items-center">
      <button
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e) => { e.preventDefault(); e.stopPropagation() }}
        aria-label="Edit location"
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
          Click here to edit location
        </span>
      )}
    </span>
  )
}

// ─── Individual community card ─────────────────────────────────────────────────

export function CommunityCardItem({
  community,
  onJoin,
}: {
  community: CommunityItem
  onJoin?: (id: string) => void
}) {
  const [hovered, setHovered] = useState(false)

  return (
    <Link
      href={`/community/${community.slug ?? community.id}`}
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
      <div className={['relative w-full aspect-video overflow-hidden', community.isSoldOut ? 'grayscale opacity-60' : ''].join(' ')}>
        <Image
          src={community.imageUrl}
          alt={community.title}
          fill
          className="object-cover"
          sizes="(max-width: 768px) calc(100vw - 96px), (max-width: 1024px) calc(50vw - 72px), (max-width: 1280px) calc(33vw - 60px), calc(25vw - 60px)"
        />
        <div className={`absolute top-2 left-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : 'opacity-0'}`}><EventShareButton item={community} kind="community" /></div>
        <div className={`absolute top-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : 'opacity-0'}`}><EventWishlistButton item={community} kind="community" /></div>
        {/* Category left, status badge right — the same pairing the event cards
            use, so an event and a community sitting side by side in the mixed
            /explore grid read as the same kind of thing. */}
        <CardTagRow
          category={community.category}
          types={community.isSoldOut || !community.badgeType ? undefined : [community.badgeType]}
          className={`absolute bottom-2 left-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>

      {/* Card body */}
      <div className="px-4 pt-3.5 pb-4 flex flex-col gap-1.5 flex-1">

        {/* Logo (top-left) + title & venue (right) */}
        <div className="flex items-start gap-3">
          <div
            className="relative w-12 h-12 rounded-lg shrink-0 flex items-center justify-center overflow-hidden"
            style={{ backgroundColor: GREEN, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
          >
            {community.logoUrl ? (
              <Image src={community.logoUrl} alt="" fill className="object-cover" sizes="48px" />
            ) : (
              <span className="text-title font-bold select-none" style={{ color: ON_GREEN }}>
                {community.title.charAt(0).toUpperCase()}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1 min-w-0">
            <h3 className="text-title font-bold leading-snug line-clamp-2" style={{ color: TEXT }}>
              {community.title}
            </h3>
            {community.venue && (
              <div className="flex items-center gap-1.5 min-w-0">
                <LocationPinIcon color={TEXT} />
                <span className="text-body line-clamp-1 min-w-0" style={{ color: TEXT }}>
                  {community.venue}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Member count (left) + View details button (right) */}
        <div className="flex items-center justify-between mt-auto pt-1.5 gap-2">
          <span>
            {community.isSoldOut ? (
              <span className="text-title font-bold" style={{ color: MUTED }}>Full</span>
            ) : (
              <>
                <span className="text-title font-bold" style={{ color: GREEN }}>{community.memberCount}</span>
                <span className="text-body font-normal" style={{ color: TEXT }}> members</span>
              </>
            )}
          </span>
          <button
            onClick={(e) => { if (onJoin) { e.preventDefault(); e.stopPropagation(); onJoin(community.id) } }}
            aria-label={`View details for ${community.title}`}
            disabled={community.isSoldOut}
            className="nf-btn-sm shrink-0 px-4 py-1.5 rounded-lg text-control font-bold transition-all duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: community.isSoldOut ? MUTED_FILL : GREEN,
              color: ON_GREEN,
              cursor: community.isSoldOut ? 'not-allowed' : 'pointer',
            }}
          >
            {community.isSoldOut ? 'Full' : 'View details'}
          </button>
        </div>
      </div>
    </Link>
  )
}

// ─── Online community card ─────────────────────────────────────────────────────

function OnlineCommunityCard({
  community,
  onJoin,
}: {
  community: CommunityItem
  onJoin?: (id: string) => void
}) {
  const [hovered, setHovered] = useState(false)

  return (
    <Link
      href={`/community/${community.slug ?? community.id}`}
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
      <div className={['relative w-full aspect-video overflow-hidden', community.isSoldOut ? 'grayscale opacity-60' : ''].join(' ')}>
        <Image
          src={community.imageUrl}
          alt={community.title}
          fill
          className="object-cover"
          sizes="(max-width: 768px) calc(100vw - 96px), (max-width: 1024px) calc(50vw - 72px), (max-width: 1280px) calc(33vw - 60px), calc(25vw - 60px)"
          style={{ transform: hovered ? 'scale(1.05)' : 'scale(1)', transition: 'transform 0.3s ease' }}
        />
        <div className={`absolute top-2 left-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : 'opacity-0'}`}><EventShareButton item={community} kind="community" /></div>
        <div className={`absolute top-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : 'opacity-0'}`}><EventWishlistButton item={community} kind="community" /></div>
        {/* Category left, status badge right — the same pairing the event cards
            use, so an event and a community sitting side by side in the mixed
            /explore grid read as the same kind of thing. */}
        <CardTagRow
          category={community.category}
          types={community.isSoldOut || !community.badgeType ? undefined : [community.badgeType]}
          className={`absolute bottom-2 left-2 right-2 transition-opacity duration-150 ${hovered ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>

      {/* Card body */}
      <div className="p-3 flex flex-col gap-1.5 flex-1">

        {/* Logo (top-left) + title & venue (right) */}
        <div className="flex items-start gap-3">
          <div
            className="relative w-12 h-12 rounded-lg shrink-0 flex items-center justify-center overflow-hidden"
            style={{ backgroundColor: GREEN, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
          >
            {community.logoUrl ? (
              <Image src={community.logoUrl} alt="" fill className="object-cover" sizes="48px" />
            ) : (
              <span className="text-title font-bold select-none" style={{ color: ON_GREEN }}>
                {community.title.charAt(0).toUpperCase()}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1 min-w-0">
            <h3 className="text-title font-bold leading-snug line-clamp-2" style={{ color: TEXT }}>
              {community.title}
            </h3>
            {community.venue && (
              <div className="flex items-center gap-1.5 min-w-0">
                <VideoCallIcon color={TEXT} />
                <span className="text-body line-clamp-1 min-w-0" style={{ color: TEXT }}>
                  {community.venue}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Member count (left) + View details button (right) */}
        <div className="flex items-center justify-between mt-auto pt-1.5 gap-2">
          <span>
            {community.isSoldOut ? (
              <span className="text-title font-bold" style={{ color: MUTED }}>Full</span>
            ) : (
              <>
                <span className="text-title font-bold" style={{ color: GREEN }}>{community.memberCount}</span>
                <span className="text-body font-normal" style={{ color: TEXT }}> members</span>
              </>
            )}
          </span>
          <button
            onClick={(e) => { if (onJoin) { e.preventDefault(); e.stopPropagation(); onJoin(community.id) } }}
            aria-label={`View details for ${community.title}`}
            disabled={community.isSoldOut}
            className="nf-btn-sm shrink-0 px-4 py-1.5 rounded-lg text-control font-bold transition-all duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: community.isSoldOut ? MUTED_FILL : GREEN,
              color: ON_GREEN,
              cursor: community.isSoldOut ? 'not-allowed' : 'pointer',
            }}
          >
            {community.isSoldOut ? 'Full' : 'View details'}
          </button>
        </div>
      </div>
    </Link>
  )
}

// ─── Online communities row ────────────────────────────────────────────────────

function OnlineCommunitiesRow({
  communities,
  seeAllHref,
  onJoin,
  isLoading = false,
}: {
  communities: CommunityItem[]
  seeAllHref: string
  onJoin?: (id: string) => void
  isLoading?: boolean
}) {
  const [activeTab, setActiveTab] = useState('All')
  const onlineCommunities = communities.filter((c) => c.category === 'online')

  const filtered: CommunityItem[] = (() => {
    if (activeTab === 'All') return onlineCommunities
    if (activeTab === 'Recommended')
      return onlineCommunities.filter((c) => c.badgeType === 'recommended')
    if (activeTab === 'Free')
      return onlineCommunities.filter((c) => c.price === 'Free')
    if (activeTab === 'This Week')
      return onlineCommunities.filter((c) => c.badgeType === 'today')
    if (activeTab === 'Selling Fast')
      return onlineCommunities.filter((c) => c.badgeType === 'selling-fast')
    return onlineCommunities
  })()

  const showSeeAll = onlineCommunities.length > GRID_LIMIT
  const visible = showSeeAll ? filtered.slice(0, GRID_LIMIT - 1) : filtered

  return (
    <section aria-label="Online Communities" className="pb-6 lg:pb-10">
      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 lg:px-12 mb-4">
        <h2 className="text-section font-extrabold tracking-[-0.5px]" style={{ color: TEXT }}>
          Online Communities
        </h2>
        <Link
          href={seeAllHref}
          aria-label="View all online communities"
          className="nf-hit hidden sm:flex items-center gap-1.5 text-body font-semibold transition-opacity hover:opacity-70"
          style={{ color: GREEN }}
        >
          View all
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
          </svg>
        </Link>
      </div>

      {/* Filter tabs */}
      <div className="px-4 sm:px-6 lg:px-12 mb-5">
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-0.5">
          {ONLINE_FILTER_TABS.map((tab) => {
            const active = tab === activeTab
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                aria-pressed={active}
                className="nf-btn-sm flex-none px-4 py-1.5 rounded-lg text-control font-semibold whitespace-nowrap transition-all duration-150"
                style={
                  active
                    ? { backgroundColor: GREEN, color: ON_GREEN, border: `2px solid ${GREEN}` }
                    : { backgroundColor: 'transparent', color: TEXT, border: `2px solid ${CONTROL_BORDER}` }
                }
              >
                {tab}
              </button>
            )
          })}
        </div>
      </div>

      <div className="px-4 sm:px-6 lg:px-12 pb-3">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {Array.from({ length: GRID_LIMIT }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        ) : onlineCommunities.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-9 lg:py-14 gap-3" style={{ color: MUTED }}>
            <VideoCallIcon color={MUTED} />
            <p className="text-body">No online communities right now. Check back soon.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-9 lg:py-14 gap-3" style={{ color: MUTED }}>
            <VideoCallIcon color={MUTED} />
            <p className="text-body">No online communities in this category yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {visible.map((c) => (
              <OnlineCommunityCard key={c.id} community={c} onJoin={onJoin} />
            ))}
            {showSeeAll && <SeeAllTile communities={onlineCommunities} href={seeAllHref} />}
          </div>
        )}
      </div>
    </section>
  )
}

// ─── "See All" grid tile ───────────────────────────────────────────────────────

function SeeAllTile({ communities, href }: { communities: CommunityItem[]; href: string }) {
  const [hovered, setHovered] = useState(false)
  const previews = communities.slice(0, 4)
  const placeholders = Math.max(0, 4 - previews.length)

  const tileBg = hovered ? GREEN : LINEN
  const labelFg = hovered ? ON_GREEN : TEXT

  return (
    <Link
      href={href}
      aria-label="View all communities"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="rounded-lg flex flex-col items-center justify-center gap-4 lg:gap-5"
      style={{
        backgroundColor: tileBg,
        // Borderless at rest, exactly like CommunityCardItem — see the matching
        // note on SeeAllTile in EventsCarousel.tsx.
        border: hovered ? `2px solid ${GREEN}` : '2px solid transparent',
        minHeight: 240,
        boxShadow: hovered ? '0 12px 28px rgba(0,0,0,0.15)' : '0 1px 4px rgba(0,0,0,0.06)',
        transform: hovered ? 'translateY(-6px)' : 'translateY(0)',
        transition: 'transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease, background-color 0.15s ease',
      }}
    >
      {/* 2×2 preview grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: 136, height: 136 }}>
        {previews.map((c, i) => (
          <div key={i} className="relative rounded-lg overflow-hidden" style={{ backgroundColor: BORDER }}>
            <Image src={c.imageUrl} alt="" fill className="object-cover" sizes="65px" />
          </div>
        ))}
        {Array.from({ length: placeholders }).map((_, i) => (
          <div key={`ph-${i}`} className="rounded-lg"
            style={{ backgroundColor: hovered ? 'rgba(242,239,234,0.2)' : BORDER }} />
        ))}
      </div>

      {/* Label — font sizes match community title (text-title font-bold) and date/venue (text-body) */}
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="text-title font-bold" style={{ color: labelFg, transition: 'color 0.15s ease' }}>
          View all
        </span>
        <span className="text-body flex items-center gap-1"
          style={{ color: labelFg, transition: 'color 0.15s ease' }}>
          Browse all communities
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
          </svg>
        </span>
      </div>
    </Link>
  )
}

// ─── Icons ─────────────────────────────────────────────────────────────────────


function VideoCallIcon({ color = TEXT }: { color?: string }) {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill={color}>
      <path d="M4.5 4.5a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h8.25a3 3 0 0 0 3-3v-9a3 3 0 0 0-3-3H4.5ZM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06Z" />
    </svg>
  )
}

// ─── Main component ────────────────────────────────────────────────────────────

const GRID_LIMIT = 4

export function CommunityCarousel({
  communities,
  location,
  seeAllHref,
  onlineSeeAllHref,
  isLoading = false,
  onJoin,
  locationSlot,
}: CommunityCarouselProps) {
  const [activeTab, setActiveTab] = useState('All')

  const offlineCommunities = communities.filter((c) => c.category !== 'online')

  const filtered: CommunityItem[] = (() => {
    if (activeTab === 'All') return offlineCommunities
    if (activeTab === 'Recommended')
      return offlineCommunities.filter((c) => c.badgeType === 'recommended')
    if (activeTab === 'Tech') return offlineCommunities.filter((c) => c.category === 'tech')
    if (activeTab === 'Arts') return offlineCommunities.filter((c) => c.category === 'arts')
    if (activeTab === 'Sports') return offlineCommunities.filter((c) => c.category === 'sports')
    if (activeTab === 'Food') return offlineCommunities.filter((c) => c.category === 'food')
    return offlineCommunities
  })()

  const showSeeAll = offlineCommunities.length > GRID_LIMIT
  const visible = showSeeAll ? filtered.slice(0, GRID_LIMIT - 1) : filtered

  return (
    <section aria-label={`Communities in ${location}`} className="py-5 lg:py-8">

      {/* ── Section header ── */}
      <div className="flex items-center justify-between px-4 sm:px-6 lg:px-12 mb-5">
        <h2 className="text-section font-extrabold tracking-[-0.5px] flex items-center gap-1" style={{ color: TEXT }}>
          Communities in{' '}
          <span className="relative inline-flex items-center gap-2">
            <span style={{ color: GREEN }}>{location}</span>
            {locationSlot ?? <EditLocationButton />}
          </span>
        </h2>
        <Link
          href={seeAllHref}
          aria-label={`View all communities in ${location}`}
          className="nf-hit hidden sm:flex items-center gap-1.5 text-body font-semibold transition-opacity hover:opacity-70"
          style={{ color: GREEN }}
        >
          View all
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
          </svg>
        </Link>
      </div>

      {/* ── Filter tabs ── */}
      <div className="px-4 sm:px-6 lg:px-12 mb-5">
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-0.5">
          {FILTER_TABS.map((tab) => {
            const active = tab === activeTab
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                aria-pressed={active}
                className="nf-btn-sm flex-none px-4 py-1.5 rounded-lg text-control font-semibold whitespace-nowrap transition-all duration-150"
                style={
                  active
                    ? { backgroundColor: GREEN, color: ON_GREEN, border: `2px solid ${GREEN}` }
                    : { backgroundColor: 'transparent', color: TEXT, border: `2px solid ${CONTROL_BORDER}` }
                }
              >
                {tab}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── Community grid ── */}
      <div className="px-4 sm:px-6 lg:px-12 pb-5 lg:pb-8">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {Array.from({ length: GRID_LIMIT }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-9 lg:py-14 gap-3" style={{ color: MUTED }}>
            <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />
            </svg>
            <p className="text-body">No communities in this category yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
            {visible.map((c) => (
              <CommunityCardItem key={c.id} community={c} onJoin={onJoin} />
            ))}
            {showSeeAll && <SeeAllTile communities={communities} href={seeAllHref} />}
          </div>
        )}
      </div>

      <OnlineCommunitiesRow communities={communities} seeAllHref={onlineSeeAllHref ?? seeAllHref} onJoin={onJoin} isLoading={isLoading} />
    </section>
  )
}

// ─── Usage example ─────────────────────────────────────────────────────────────
// <CommunityCarousel
//   communities={SAMPLE_COMMUNITIES}
//   location="Thiruvananthapuram"
//   seeAllHref="/communities/thiruvananthapuram"
// />
