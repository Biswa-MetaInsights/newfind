import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/event-server";

// Issue #42: /robots.txt used to fall through to the 404 page.
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/dashboard", "/organizer", "/checkout", "/chat", "/notifications", "/reset-password", "/verify-email", "/badge-preview"],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
