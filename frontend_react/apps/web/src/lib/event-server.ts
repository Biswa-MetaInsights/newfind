// Server-side event fetch used by generateMetadata + the OG/story image routes.
// Reuses the same data-source switch (dummy fixtures vs live gateway) as the
// pages, and never throws — returns null so callers can render a safe fallback.
import "@/lib/api-config"; // ensures the axios base URL is configured on the server
import { eventsSource } from "@/lib/data-source";
import type { Event } from "@eventmind/types";

export async function getEventForShare(id: string): Promise<Event | null> {
  try {
    const { data } = await eventsSource.get(id);
    return data && (data.status ?? "").toLowerCase() !== "cancelled" ? data : null;
  } catch {
    return null;
  }
}

/** Absolute origin for building shareable links, canonicals, the sitemap and
 *  metadataBase. Falls back to the production domain outside development, so a
 *  deploy missing the env var never publishes localhost URLs to search engines. */
export function siteOrigin(): string {
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://www.newfind.events");
  return origin.replace(/\/$/, "");
}
