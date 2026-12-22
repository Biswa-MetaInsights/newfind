// ─────────────────────────────────────────────────────────────────────────────
//  Site content edited in the admin console (/admin/content).
//
//  ⚠️ EVERY SLOT IS OPTIONAL. A slot an admin never saved is absent, and a
//  failed or slow fetch looks the same — so every reader keeps the copy built
//  into its component as the default and only REPLACES fields that arrive.
//  Never render a blank because content didn't load.
//
//  The shapes and length limits are enforced server-side
//  (backend/services/user/app/api/admin_endpoints.py → SLOTS). The CMS edits
//  copy and links only; colours, type and layout stay in code.
// ─────────────────────────────────────────────────────────────────────────────

import { useQuery } from "@tanstack/react-query";
import { siteContentApi } from "@eventmind/api";

export interface AnnouncementContent {
  enabled: boolean;
  message: string;
  link_label: string;
  link_href: string;
  tone: "info" | "warning";
}

export interface HeroContent {
  headline: string[];
  bold: string;
  text: string;
  text_with_count: string;
}

export interface FeaturedContent {
  enabled: boolean;
  title: string;
  event_ids: string[];
}

export interface FooterContent {
  tagline: string;
  x_url: string;
  instagram_url: string;
  linkedin_url: string;
}

export interface PageContent {
  title: string;
  body: string;
}

export interface SiteContent {
  announcement?: AnnouncementContent;
  home_hero?: HeroContent;
  featured_events?: FeaturedContent;
  footer?: FooterContent;
  page_about?: PageContent;
  page_help?: PageContent;
}

export const SITE_CONTENT_KEY = ["site-content"] as const;

export function useSiteContent(): SiteContent {
  const { data } = useQuery({
    queryKey: SITE_CONTENT_KEY,
    queryFn: () => siteContentApi.get().then((r) => r.data as SiteContent),
    retry: false,
    staleTime: 60 * 1000,
  });
  return data ?? {};
}

/** The built-in About and Help copy, shown until an admin saves their own. */
export const PAGE_DEFAULTS: Record<"page_about" | "page_help", PageContent> = {
  page_about: {
    title: "About NewFind",
    body: "NewFind helps you find events and experiences near you or online.\n\nDeveloped and powered by MetaInsights BV.",
  },
  page_help: {
    title: "Help",
    body: "Browse events from the home page or Explore, open an event to see its details, and book a ticket from the event page.\n\nOrganisers can create events from Create Event once their organiser account is approved.",
  },
};

/** A link from content: internal paths go through next/link, https opens out. */
export const isExternal = (href: string) => href.startsWith("https://");
