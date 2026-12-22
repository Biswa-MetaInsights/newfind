// /robots.txt. Private pages are kept out of results with a `noindex` meta tag
// (see NO_INDEX in lib/seo.ts), NOT a Disallow line here: a disallowed page can
// still be indexed from links, because the crawler never gets to read the tag.
import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/event-server";

// The one part of the API crawlers may read is the public event search: they run
// the page's scripts, and Explore's results come from it.
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: [{ userAgent: "*", allow: ["/", "/api/event/search"], disallow: ["/api/", "/auth/google/", "/auth/facebook/"] }],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
