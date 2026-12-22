// /sitemap.xml — the public pages, the city pages with enough listings to be
// worth a search result, and every upcoming public event.
// Built on request, NOT during `next build`: the build reads every city at once,
// which can hit the API's rate limit, and a prerendered sitemap would then be
// served without its events. The reads behind it are cached, so a request is cheap.
import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { searchAllEvents, siteOrigin } from "@/lib/event-server";
import { applyFilter, isIndexable, LANDING_CITIES, LANDING_FILTERS, landingPath, MIN_CITY_EVENTS } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";
import { BRUSSELS_TRANSLATIONS } from "@/lib/landing-translations";

// Ids and dates only: the full rows are too large for one cache entry.
const upcomingEvents = unstable_cache(
  async () => {
    const today = new Date().toISOString().slice(0, 10);
    const events = await searchAllEvents({ status: "published", date_from: today });
    return events.map(({ id, updated_at }) => ({ id, updated_at }));
  },
  ["sitemap-events"],
  { revalidate: 3600 },
);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = siteOrigin();
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: `${origin}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${origin}/explore`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${origin}/events`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${origin}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${origin}/help`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${origin}/privacy-policy`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${origin}/terms-and-conditions`, changeFrequency: "yearly", priority: 0.1 },
  ];

  for (const city of LANDING_CITIES) {
    const events = await cityEvents(city.slug);
    for (const filter of [undefined, ...LANDING_FILTERS]) {
      if (!isIndexable(applyFilter(events, filter, city, now).length, filter)) continue;
      pages.push({ url: `${origin}${landingPath(city, filter)}`, lastModified: now, changeFrequency: "daily", priority: filter ? 0.7 : 0.8 });
    }
    if (city.slug === "brussels" && events.length >= MIN_CITY_EVENTS) {
      for (const t of BRUSSELS_TRANSLATIONS) pages.push({ url: `${origin}${t.path}`, lastModified: now, changeFrequency: "daily", priority: 0.8 });
    }
  }

  const events = await upcomingEvents();
  return [
    ...pages,
    ...events.map((e) => ({
      url: `${origin}/event/${e.id}`,
      lastModified: e.updated_at ? new Date(e.updated_at) : undefined,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
