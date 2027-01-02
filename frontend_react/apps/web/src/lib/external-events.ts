import type { Event } from "@eventmind/types";

const PROVIDER_DOMAINS = new Set([
  "ticketmaster.com", "ticketmaster.be", "ticketmaster.nl", "ticketmaster.lu",
  "ticketmaster.de", "ticketmaster.fr", "ticketmaster.co.uk", "ticketmaster.ie",
  "ticketmaster.es", "ticketmaster.at", "ticketmaster.ch", "ticketmaster.se",
  "ticketmaster.dk", "ticketmaster.no", "ticketmaster.fi", "ticketmaster.it",
  "ticketmaster.pl", "ticketmaster.cz", "ticketmaster.co.nz", "ticketmaster.com.au",
  "ticketmaster.ca", "ticketmaster.com.mx", "ticketmaster.sg",
]);

const PROVIDERS: Record<string, { name: string; domains: readonly string[] }> = {
  ticketmaster: { name: "Ticketmaster", domains: [...PROVIDER_DOMAINS] },
  openagenda: { name: "OpenAgenda", domains: ["openagenda.com"] },
  helsinki: { name: "Helsinki Events", domains: ["tapahtumat.hel.fi", "hel.fi", "helsinki.fi", "helmet.fi", "myhelsinki.fi", "lippu.fi", "tiketti.fi", "helsinginkaupunginmuseo.fi"] },
  "nyc-parks": { name: "NYC Parks", domains: ["nycgovparks.org", "nycparks.gov"] },
  gridzae: { name: "Gridzae", domains: ["gridzae.com"] },
  fossunited: { name: "FOSS United", domains: ["fossunited.org"] },
  techsnap: { name: "Techsnap", domains: ["techsnap.in"] },
  "blr-today": { name: "original listing", domains: ["bookmyshow.com", "district.in", "total-environment.com", "urbanaut.app",
    "iiwc.in", "highape.com", "allevents.in", "bangaloreinternationalcentre.org", "sofarsounds.com", "skillboxes.com",
    "sabhablr.in", "offlyn.life", "puttingscene.com", "docs.google.com", "bangaloreastronomyclub.com", "gully.tours", "attagalatta.com"] },
};

export const isExternalEvent = (event: Pick<Event, "source">): boolean =>
  !!event.source && event.source !== "native";

export const externalProviderName = (event: Pick<Event, "source">): string =>
  PROVIDERS[event.source || ""]?.name ?? "original provider";

export function externalTicketUrl(event: Pick<Event, "source" | "event_website">): string | undefined {
  const provider = PROVIDERS[event.source || ""];
  if (!provider || !event.event_website) return undefined;
  try {
    const url = new URL(event.event_website);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return undefined;
    const host = url.hostname.toLowerCase();
    return provider.domains.some(domain => host === domain || host.endsWith(`.${domain}`))
      ? url.href : undefined;
  } catch { return undefined; }
}
