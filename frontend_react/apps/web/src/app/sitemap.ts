import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/event-server";

// Issue #42: public, static pages only. Event pages are found through /explore.
const PATHS = ["/", "/explore", "/communities", "/about", "/help", "/privacy-policy", "/terms-and-conditions"];

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  return PATHS.map((path) => ({ url: `${origin}${path === "/" ? "" : path}` }));
}
