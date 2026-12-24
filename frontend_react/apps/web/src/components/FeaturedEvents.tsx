"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  The homepage's "Featured events" rail, picked by an admin in the console
//  (/admin/content → "Featured events"). Same Rail + EventCardItem as
//  "Similar events", so a featured card is literally the same card.
//
//  Picks are fetched one by one through the public event route, so a pick that
//  was later deleted, unpublished or made private simply drops out (404/401/403),
//  and a cancelled one is filtered out by status
//  instead of leaking. Renders nothing when off or when no pick survives.
// ─────────────────────────────────────────────────────────────────────────────

import { useT } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@eventmind/api";
import type { Event } from "@eventmind/types";
import { toCarouselEvent } from "@/lib/card-adapters";
import { useSiteContent } from "@/lib/site-content";
import { EventCardItem } from "./EventsCarousel";
import { Rail, RAIL_ITEM } from "./Rail";

const LIVE = new Set(["published", "registration_closed"]);

export function FeaturedEvents() {
  const tr = useT();
  const featured = useSiteContent().featured_events;
  const ids = featured?.enabled ? featured.event_ids : [];
  const { data: events = [] } = useQuery({
    queryKey: ["featured-events", ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const results = await Promise.allSettled(ids.map((id) => apiClient.get<Event>(`/event/${id}`)));
      // A cancelled pick still has a page, but it isn't something to feature.
      return results.flatMap((r) => (r.status === "fulfilled" && LIVE.has(r.value.data.status) ? [r.value.data] : []));
    },
  });

  if (!featured?.enabled || events.length === 0) return null;
  const cards = events.map(toCarouselEvent);

  return (
    <Rail title={featured.title || tr("Featured events")} itemCount={cards.length}>
      {cards.map((e) => (
        <div key={e.id} className={RAIL_ITEM}>
          <EventCardItem event={e} />
        </div>
      ))}
    </Rail>
  );
}
