"use client";

import { useT } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
// PARKED 2026-08-14 (MVP) â€” `communitiesSource` dropped from this import.
import { eventsSource, isUncancelledEvent } from "@/lib/data-source";
import { useLocationStore, DEFAULT_CITY, isOnlineCity } from "@eventmind/store";
import { apiClient } from "@eventmind/api";
import { useAuthStore } from "@eventmind/store";
import type { Event } from "@eventmind/types";
import { Navbar } from "@/components/navbar/Navbar";
import { HeroChatCollage } from "@/components/HeroChatCollage";
import { EventsCarousel } from "@/components/EventsCarousel";
// PARKED 2026-08-14 (MVP) â€” import { CommunityCarousel } from "@/components/CommunityCarousel";
import { FeatureBand } from "@/components/FeatureBand";
import { FeaturedEvents } from "@/components/FeaturedEvents";
import { CategoryGrid } from "@/components/CategoryGrid";
import { CityPicker } from "@/components/CityPicker";
import { Footer } from "@/components/Footer";
// PARKED 2026-08-14 (MVP) â€” `toCommunityItem` dropped from this import.
import { toCarouselEvent } from "@/lib/card-adapters";
import { exploreHref } from "@/lib/explore-href";
import { DISCOVERY_RADIUS_KM, HOME_ONLINE_KEY, HOME_ONLINE_PARAMS, homeCityKey, homeCityParams, MAX_RADIUS_KM } from "@/lib/discovery-query";
import { PAGE_MAX_WIDTH } from "@/lib/layout";

// The private server sync populates external listings. Discovery only reads saved
// provider/native events; it never generates fictional events when a city is empty.

/** `totalEvents` is the server's count of published listings, for the headline. */
export function HomePage({ totalEvents }: { totalEvents?: number }) {
  const tr = useT();
  const router = useRouter();

  const _selectedCity = useLocationStore((s) => s.selectedCity);
  const hasHydrated = useLocationStore((s) => s._hasHydrated);
  const selectedCity = hasHydrated ? _selectedCity : DEFAULT_CITY;
  const [homeCategory, setHomeCategory] = useState<string>();

  const { data: events, isLoading: eventsLoading } = useQuery({
    queryKey: homeCityKey(selectedCity, homeCategory),
    queryFn: () => eventsSource.search(homeCityParams(selectedCity, homeCategory)).then((r) => r.data),
  });

  /* PARKED 2026-08-14 (MVP) â€” communities are deferred to Phase 2, so the city
     community query is not fired at all (not merely hidden at the render site).

  const { data: communities, isLoading: communitiesLoading } = useQuery({
    queryKey: ["communities", q, selectedCity.name],
    queryFn: () => communitiesSource.search({ q, city: selectedCity.name }).then((r) => r.data),
  });

  */

  // Online events are location-independent (stored at lat/lng 0,0), so the city-radius
  // query above filters them out. Fetch them separately so the "Online Events" row fills.
  // Filtered by FORMAT, not category â€” these events carry their own real categories
  // (Music, Technology, â€¦), so the row shows a spread of category chips.
  const { data: onlineEvents, isLoading: onlineLoading } = useQuery({
    queryKey: HOME_ONLINE_KEY,
    queryFn: () => eventsSource.search(HOME_ONLINE_PARAMS).then((r) => r.data),
  });

  /* PARKED 2026-08-14 (MVP) â€” the online-communities query, twin of the city one
     above. Online communities are city-independent, which is why this was a
     second fetch rather than a filter.

  const { data: onlineCommunities, isLoading: onlineCommLoading } = useQuery({
    queryKey: ["communities", "online", q],
    queryFn: () => communitiesSource.search({ q, category: "online" }).then((r) => r.data),
  });

  */

  const signedIn=useAuthStore(s=>s.isAuthenticated);
  const recommendations=useQuery({queryKey:['recommendations',selectedCity.lat,selectedCity.lng],queryFn:()=>apiClient.get<Event[]>('/event/recommendations',{params:{lat:selectedCity.lat,lng:selectedCity.lng,radius:DISCOVERY_RADIUS_KM}}).then(r=>r.data),enabled:hasHydrated&&signedIn});
  /* PARKED 2026-08-14 (MVP) â€” the community merge that fed <CommunityCarousel>.

     Merge city communities with online communities, de-duping by id (an online
     community could also match the city query if it ever carries a city tag).

  const seenCommunityIds = new Set<string>();
  const carouselCommunities = [...(communities ?? []), ...(onlineCommunities ?? [])]
    .filter((c) => {
      const id = String(c.id);
      if (seenCommunityIds.has(id)) return false;
      seenCommunityIds.add(id);
      return true;
    })
    .map(toCommunityItem);

  */

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--brand-bg)" }}>
      <Navbar />
      <HeroChatCollage totalEvents={totalEvents} />

      {/* Capped at PAGE_MAX_WIDTH like /event/[id]: each section keeps its own
          GUTTERS inside, so content lines up with the event page at every width
          and a 1920px screen no longer stretches four cards to ~440px each.
          The hero sits outside it — HeroChatCollage caps its own width. */}
      <main style={{ maxWidth: PAGE_MAX_WIDTH, margin: "0 auto" }}>
      <EventsCarousel
        events={(events ?? []).map(toCarouselEvent)}
        onlineEvents={(onlineEvents ?? []).map(toCarouselEvent)}
        location={tr(selectedCity.name)}
        seeAllHref={exploreHref("events", selectedCity.name, selectedCity.lat, selectedCity.lng, homeCategory ? { category: homeCategory } : undefined)}
        onCategoryChange={setHomeCategory}
        categoryFiltered={!!homeCategory}
        onlineSeeAllHref={exploreHref("events", "Online")}
        nearbyKm={isOnlineCity(selectedCity) ? undefined : DISCOVERY_RADIUS_KM}
        wider={isOnlineCity(selectedCity) ? undefined : {
          km: MAX_RADIUS_KM,
          href: exploreHref("events", selectedCity.name, selectedCity.lat, selectedCity.lng, { radius: String(MAX_RADIUS_KM), ...(homeCategory ? { category: homeCategory } : {}) }),
        }}
        isLoading={eventsLoading || onlineLoading}
        onBookNow={(id) => router.push(`/event/${id}`)}
        locationSlot={<CityPicker variant="icon" showName />}
        suggestedEvents={signedIn ? recommendations.data?.filter(isUncancelledEvent).map(toCarouselEvent) : undefined}
      />

      {/* PARKED 2026-08-14 (MVP) â€” the community carousel ("Communities in {city}"
          + the "Online Communities" row). Communities are deferred to Phase 2 and
          the word must not appear anywhere users can see it.

          To restore: uncomment this block plus, above, the two community queries,
          the carouselCommunities merge, and the three parked imports â€” then widen
          exploreHref's `view` param back to "events" | "communities".

      <CommunityCarousel
        communities={carouselCommunities}
        location={tr(selectedCity.name)}
        seeAllHref={exploreHref("communities", selectedCity.name)}
        onlineSeeAllHref={exploreHref("communities", "Online")}
        isLoading={communitiesLoading || onlineCommLoading}
        locationSlot={<CityPicker variant="icon" />}
      />

      */}

      {/* Admin-picked (/admin/content); renders nothing until turned on. */}
      <FeaturedEvents />

      <FeatureBand />

      <CategoryGrid />
      </main>

      <Footer />
    </div>
  );
}
