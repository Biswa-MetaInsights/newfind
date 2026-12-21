// Server-side community fetch used by generateMetadata + the OG/story image
// routes. Mirrors lib/event-server.ts: reuses the same data-source switch (dummy
// fixtures vs live gateway) as the pages, and never throws — returns null so
// callers can render a safe fallback.
import "@/lib/api-config"; // ensures the axios base URL is configured on the server
import { communitySource } from "@/lib/data-source";
import type { Community } from "@eventmind/types";

export async function getCommunityForShare(slug: string): Promise<Community | null> {
  try {
    const { data } = await communitySource.getBySlug(slug);
    // `/community/search` reaches the backend's search route and comes back as a
    // list, which rendered the tab title "undefined · NewFind" (issue #42).
    // Anything that isn't one named community is treated as not found.
    const community = data as Community | null;
    return community && !Array.isArray(community) && typeof community.name === "string" ? community : null;
  } catch {
    return null;
  }
}
