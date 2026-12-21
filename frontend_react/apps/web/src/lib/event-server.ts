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

/** The public domain. Production always uses it (issue #42). */
const CANONICAL_ORIGIN = "https://www.newfind.events";

/** Absolute origin for building shareable links / metadataBase. */
export function siteOrigin(): string {
  // Vercel production: ignore NEXT_PUBLIC_SITE_URL, which pointed share links,
  // og:image and the sitemap at the *.vercel.app domain. Previews keep it.
  if (process.env.VERCEL_ENV === "production") return CANONICAL_ORIGIN;
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    // Never localhost in a deployed build: share links and og:image would point
    // at the visitor's own machine (issue #42).
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : CANONICAL_ORIGIN)
  );
}
