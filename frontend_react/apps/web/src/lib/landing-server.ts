// The listings behind the city pages. One cached read per city, shared by its
// main page, its filters, its feed and the sitemap.
import { unstable_cache } from "next/cache";
import type { Event } from "@eventmind/types";
import { orLastGood, searchAllEvents } from "@/lib/event-server";
import { cityBySlug, dayIn, LANDING_RADIUS_KM } from "@/lib/landing";

const load = unstable_cache(
  async (slug: string): Promise<Event[]> => {
    const city = cityBySlug(slug)!;
    return searchAllEvents(
      { lat: city.lat, lng: city.lng, radius: LANDING_RADIUS_KM, sort: "date", date_from: dayIn(city.timezone, new Date()) },
      1000,
    );
  },
  ["landing-city"],
  { revalidate: 1800 },
);

export function cityEvents(slug: string): Promise<Event[]> {
  return orLastGood(async () => {
    const now = Date.now();
    return (await load(slug)).filter((e) => new Date(e.end_date || e.start_date).getTime() >= now);
  }, []);
}
