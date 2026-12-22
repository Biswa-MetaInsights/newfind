// Server-side event reads: generateMetadata, the OG/story image routes, the
// sitemap and every server-rendered event list. Reuses the same data-source
// switch (dummy fixtures vs live gateway) as the pages.
import "@/lib/api-config"; // ensures the axios base URL is configured on the server
import { cache } from "react";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { eventsSource } from "@/lib/data-source";
import { isAxiosError, type EventSearchParams } from "@eventmind/api";
import type { Event } from "@eventmind/types";

/**
 * One event for its page, or null when there is no public event behind the id.
 * THROWS when the API itself fails, so Next keeps the last good page rather than
 * caching "not found" and a `noindex` for a real event. `cache` makes the page,
 * its metadata and its JSON-LD share one request.
 */
export const getEventForPage = cache(async (id: string): Promise<Event | null> => {
  try {
    const { data } = await eventsSource.get(id);
    return data && (data.status ?? "").toLowerCase() !== "cancelled" ? data : null;
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    if (status && status >= 400 && status < 500 && status !== 429) return null;
    throw error;
  }
});

/** The same, but never throws: the share images render a safe fallback instead. */
export const getEventForShare = (id: string): Promise<Event | null> => getEventForPage(id).catch(() => null);

const PAGE = 200; // the search endpoint's maximum page size

/** What a list needs. Drops the long text, which a card never shows and which
 *  would otherwise be most of the HTML. */
export function listFields(event: Event): Event {
  const row = { ...event };
  delete row.description;
  delete row.content_generated;
  return row;
}

/** During `next build` a failed read is tried again after a pause: many pages read
 *  at once then, and the API's rate limit is per minute. */
async function searchWithRetry(params: EventSearchParams) {
  const pauses = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD ? [3_000, 12_000] : [];
  for (const pause of pauses) {
    try {
      return await eventsSource.search(params);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
  return eventsSource.search(params);
}

/** Every match for a search, across pages. Throws when the API does. */
export async function searchAllEvents(params: EventSearchParams, max = 10_000): Promise<Event[]> {
  const rows: Event[] = [];
  for (let offset = 0; offset < max; offset += PAGE) {
    const { data } = await searchWithRetry({ ...params, limit: PAGE, offset });
    rows.push(...data.map(listFields));
    if (data.length < PAGE) break;
  }
  return rows.filter((e) => (e.visibility ?? "public") === "public");
}

/**
 * For pages regenerated in the background. A failed read THROWS at run time, so
 * Next keeps serving the last good page instead of caching an empty one. Only
 * during `next build`, where there is no earlier page to keep, does it fall back.
 */
export async function orLastGood<T>(load: () => Promise<T>, duringBuild: T): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return duringBuild;
    throw error;
  }
}

/** The public domain. Production always uses it (issue #42). */
const CANONICAL_ORIGIN = "https://www.newfind.events";

/** Absolute origin for shareable links, canonicals, the sitemap and metadataBase. */
export function siteOrigin(): string {
  // Vercel production: ignore NEXT_PUBLIC_SITE_URL, which pointed share links,
  // og:image and the sitemap at the *.vercel.app domain. Previews keep it.
  if (process.env.VERCEL_ENV === "production") return CANONICAL_ORIGIN;
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    // Never localhost in a deployed build: share links and og:image would point
    // at the visitor's own machine (issue #42).
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : CANONICAL_ORIGIN);
  return origin.replace(/\/$/, "");
}
