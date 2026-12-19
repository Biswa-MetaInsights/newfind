// /sitemap.xml — the public pages plus every upcoming published event, so new
// listings are discovered without waiting for a crawler to find a link to them.
// Regenerated at most hourly. Never throws: if the event API is down the static
// pages are still served.
import type { MetadataRoute } from "next";
import "@/lib/api-config";
import { eventsSource } from "@/lib/data-source";
import { siteOrigin } from "@/lib/event-server";
import type { Event } from "@eventmind/types";

export const revalidate = 3600;

const PAGE = 200;
const MAX_EVENTS = 10_000; // well under the 50,000-URL limit of one sitemap file

async function upcomingEvents(): Promise<Event[]> {
  const today = new Date().toISOString().slice(0, 10);
  const rows: Event[] = [];
  try {
    for (let offset = 0; offset < MAX_EVENTS; offset += PAGE) {
      const { data } = await eventsSource.search({ status: "published", date_from: today, limit: PAGE, offset });
      rows.push(...data);
      if (data.length < PAGE) break;
    }
  } catch {
    // Keep whatever was fetched; the static entries below still ship.
  }
  return rows.filter((e) => (e.visibility ?? "public") === "public");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const now = new Date();
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${origin}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${origin}/explore`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${origin}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${origin}/help`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${origin}/privacy-policy`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${origin}/terms-and-conditions`, changeFrequency: "yearly", priority: 0.1 },
  ];
  const events = await upcomingEvents();
  const eventPages: MetadataRoute.Sitemap = events.map((e) => ({
    url: `${origin}/event/${e.id}`,
    lastModified: e.updated_at ? new Date(e.updated_at) : undefined,
    changeFrequency: "weekly",
    priority: 0.8,
  }));
  return [...staticPages, ...eventPages];
}
