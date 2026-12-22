"use client";

// The home-page event card on the home-page grid, for server-rendered lists: the
// page passes plain card data and the links are in the HTML it sends.
import { useRouter } from "next/navigation";
import { CARD_GRID, EventCardItem, type CarouselEvent } from "./EventsCarousel";

export function EventCardGrid({ events }: { events: CarouselEvent[] }) {
  const router = useRouter();
  return (
    <div className={CARD_GRID}>
      {events.map((e) => <EventCardItem key={e.id} event={e} onBookNow={(id) => router.push(`/event/${id}`)} />)}
    </div>
  );
}
