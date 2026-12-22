// Search-engine helpers shared by the root layout, robots.ts, sitemap.ts and the
// event page's structured data. Server-only in practice (no hooks, no window).
import type { Metadata } from "next";
import { DEFAULT_CURRENCY, type Event } from "@eventmind/types";
import { siteOrigin } from "@/lib/event-server";
import { locationLabel } from "@/lib/event-media";
import { isExternalEvent } from "@/lib/external-events";
import { SOCIAL_PROFILES } from "@/lib/social";

/** The default share card. A page that sets its own `openGraph` replaces the root
 *  layout's whole object, image included, so it has to name this again. */
const SHARE_IMAGE = { url: "/brand/newfind-og-1200x630.png", width: 1200, height: 630, alt: "NewFind" };

/** Metadata for a public page: title, description, its one canonical address and
 *  the matching share card. `languages` lists translations of the same page. */
export function pageMetadata({ title, description, path, index = true, languages, feed }: {
  title: string;
  description: string;
  path: string;
  index?: boolean;
  languages?: Record<string, string>;
  feed?: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path, languages, types: feed ? { "application/rss+xml": feed } : undefined },
    robots: index ? undefined : { index: false, follow: true },
    openGraph: { title, description, url: path, siteName: "NewFind", type: "website", images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE.url] },
  };
}

/** Metadata for signed-in / transactional pages: never in a search result,
 *  but links on them are still followed. Spread into a layout's `metadata`. */
export const NO_INDEX: Metadata = { robots: { index: false, follow: true } };

/** Google shows ~155–160 characters; cut on a word boundary. */
export function metaDescription(text: string | undefined, max = 158): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : cut.length)}…`;
}

/** Serialise JSON-LD safely for an inline <script> (no `</script>` breakout). */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** schema.org WebSite + Organization for the root layout. */
export function siteJsonLd() {
  const origin = siteOrigin();
  const profiles = Object.values(SOCIAL_PROFILES).filter(Boolean);
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "NewFind",
      url: origin,
      potentialAction: {
        "@type": "SearchAction",
        target: `${origin}/explore?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "NewFind",
      url: origin,
      logo: `${origin}/brand/pwa-512.png`,
      sameAs: profiles.length ? profiles : undefined,
      parentOrganization: { "@type": "Organization", name: "MetaInsights BV" },
    },
  ];
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** schema.org Event — what makes an event eligible for Google's event results. */
export function eventJsonLd(event: Event, url: string) {
  const loc = (event.location ?? {}) as Record<string, unknown>;
  const format = (event.event_type ?? "").toLowerCase();
  const online = format === "online";
  const hybrid = format === "hybrid";

  const place = {
    "@type": "Place",
    name: str(loc.name) ?? str(loc.city) ?? locationLabel(event),
    address: {
      "@type": "PostalAddress",
      streetAddress: str(loc.address),
      addressLocality: str(loc.city),
      addressCountry: str(loc.country),
    },
    ...(typeof loc.latitude === "number" && typeof loc.longitude === "number"
      ? { geo: { "@type": "GeoCoordinates", latitude: loc.latitude, longitude: loc.longitude } }
      : {}),
  };
  const virtual = { "@type": "VirtualLocation", url: str(event.event_website) ?? url };

  const status = (event.status ?? "").toLowerCase();
  const soldOut = event.capacity > 0 && event.tickets_sold >= event.capacity;
  // An imported listing's price is stored as 0 because the feed gives none.
  // Publishing that as an offer would tell Google the event is free.
  const priceKnown = !isExternalEvent(event) || Number(event.price) > 0;

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: metaDescription(event.description, 500) || undefined,
    startDate: event.start_date,
    endDate: event.end_date || undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: online
      ? "https://schema.org/OnlineEventAttendanceMode"
      : hybrid
        ? "https://schema.org/MixedEventAttendanceMode"
        : "https://schema.org/OfflineEventAttendanceMode",
    location: online ? virtual : hybrid ? [place, virtual] : place,
    // A real cover if there is one; otherwise the branded share card, never the
    // picsum placeholder (a random stock photo misdescribes the event).
    image: [str(event.image_url) ?? `${url}/opengraph-image`],
    url,
    inLanguage: str(event.language),
    keywords: event.tags?.length ? event.tags.join(", ") : undefined,
    // Only when we know who runs it: an imported listing is NOT organised by NewFind.
    organizer: str(event.organization_name)
      ? { "@type": "Organization", name: str(event.organization_name), url: str(event.event_website) }
      : undefined,
    offers: !priceKnown ? undefined : {
      "@type": "Offer",
      url: str(event.event_website) ?? url,
      price: Number(event.price ?? 0),
      priceCurrency: event.currency ?? DEFAULT_CURRENCY,
      availability:
        soldOut || status === "registration_closed"
          ? "https://schema.org/SoldOut"
          : "https://schema.org/InStock",
      validFrom: event.created_at,
    },
  };
}

/** schema.org breadcrumb + list for a page that lists events. */
export function eventListJsonLd(name: string, crumbs: { name: string; path: string }[], events: Event[]) {
  const origin = siteOrigin();
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${origin}${c.path}` })),
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name,
      itemListElement: events.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.title, url: `${origin}/event/${e.id}` })),
    },
  ];
}
