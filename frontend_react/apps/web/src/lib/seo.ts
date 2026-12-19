// Search-engine helpers shared by the root layout, robots.ts, sitemap.ts and the
// event page's structured data. Server-only in practice (no hooks, no window).
import type { Metadata } from "next";
import { DEFAULT_CURRENCY, type Event } from "@eventmind/types";
import { siteOrigin } from "@/lib/event-server";
import { locationLabel } from "@/lib/event-media";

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
    ...(typeof loc.lat === "number" && typeof loc.lng === "number"
      ? { geo: { "@type": "GeoCoordinates", latitude: loc.lat, longitude: loc.lng } }
      : {}),
  };
  const virtual = { "@type": "VirtualLocation", url: str(event.event_website) ?? url };

  const status = (event.status ?? "").toLowerCase();
  const soldOut = event.capacity > 0 && event.tickets_sold >= event.capacity;
  const offerUrl = str(event.event_website) ?? url;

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
    offers: {
      "@type": "Offer",
      url: offerUrl,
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
