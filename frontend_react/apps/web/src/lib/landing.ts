// The public city pages (/events/<city>, /events/<city>/<filter>) and their
// French and Dutch Brussels versions: which exist, what each one lists, and
// whether it has enough on it to be worth a search result.
//
// Pure functions and data only: the fetching is in landing-server.ts and the
// markup in components/EventLanding.tsx.
import type { Event } from "@eventmind/types";
import { isExternalEvent } from "@/lib/external-events";

export interface LandingCity {
  slug: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  timezone: string;
  /** Local knowledge for the intro: true all year, never a claim about listings. */
  note: string;
}

/** ⚠️ Add a city only when the catalogue has listings for it; a page below
 *  MIN_CITY_EVENTS is served but kept out of search results and the sitemap. */
export const LANDING_CITIES: LandingCity[] = [
  { slug: "brussels", name: "Brussels", country: "Belgium", lat: 50.8503, lng: 4.3517, timezone: "Europe/Brussels",
    note: "Brussels works in French and Dutch, and much of its international community in English, so check the language of an event before you go. Metro, trams and buses run by STIB/MIVB reach most venues in the city." },
  { slug: "geneva", name: "Geneva", country: "Switzerland", lat: 46.2044, lng: 6.1432, timezone: "Europe/Zurich",
    note: "Geneva sits on the French border, so events in neighbouring towns are often a short tram or train ride away. Most local listings are in French." },
  { slug: "lille", name: "Lille", country: "France", lat: 50.6292, lng: 3.0573, timezone: "Europe/Paris",
    note: "Lille, Roubaix, Tourcoing and Villeneuve-d'Ascq share one metro network, so this page covers all of them. High-speed trains also make Lille an easy day trip from Brussels." },
  { slug: "luxembourg", name: "Luxembourg", country: "Luxembourg", lat: 49.6116, lng: 6.1319, timezone: "Europe/Luxembourg",
    note: "Standard-class public transport is free across Luxembourg, which makes an evening in Esch-sur-Alzette or Mondorf-les-Bains as easy as one in the capital." },
  { slug: "london", name: "London", country: "United Kingdom", lat: 51.5074, lng: -0.1278, timezone: "Europe/London",
    note: "London events are spread widely, so check the venue before you book two in one day." },
  { slug: "paris", name: "Paris", country: "France", lat: 48.8566, lng: 2.3522, timezone: "Europe/Paris",
    note: "Many events listed for Paris take place in the wider region, so look at the venue address as well as the city name." },
  { slug: "helsinki", name: "Helsinki", country: "Finland", lat: 60.1699, lng: 24.9384, timezone: "Europe/Helsinki",
    note: "Many Helsinki listings come from the city's own open calendar, including playgrounds, libraries and cultural centres. Descriptions are often in Finnish." },
  { slug: "amsterdam", name: "Amsterdam", country: "Netherlands", lat: 52.3676, lng: 4.9041, timezone: "Europe/Amsterdam",
    note: "Most Amsterdam venues are reachable by tram, metro or bike." },
  { slug: "budapest", name: "Budapest", country: "Hungary", lat: 47.4979, lng: 19.0402, timezone: "Europe/Budapest",
    note: "Budapest is split by the Danube, so check whether a venue is on the Buda or the Pest side." },
  { slug: "berlin", name: "Berlin", country: "Germany", lat: 52.52, lng: 13.405, timezone: "Europe/Berlin",
    note: "Berlin is large and its venues are spread across many districts, so allow time to travel between two events." },
];

/** "Around the city". The city pages' own distance, separate from DISCOVERY_RADIUS_KM. */
export const LANDING_RADIUS_KM = 25;
export const MIN_CITY_EVENTS = 5;
export const MIN_FILTER_EVENTS = 3;
/** Rows printed on a page; the rest are one click away on Explore. */
export const MAX_LISTED = 48;

export const cityBySlug = (slug: string) => LANDING_CITIES.find((c) => c.slug === slug);

export interface LandingFilter {
  slug: string;
  /** Reads after the city name's "in": "<label> in Brussels". */
  label: string;
  /** Link text beside the other filters. */
  short: string;
  /** The catalogue category it selects; absent for the date and price filters. */
  category?: string;
}

export const LANDING_FILTERS: LandingFilter[] = [
  { slug: "this-weekend", label: "Things to do this weekend", short: "This weekend" },
  { slug: "free", label: "Free events", short: "Free" },
  { slug: "music", label: "Music events", short: "Music", category: "Music" },
  { slug: "arts-and-culture", label: "Arts and culture events", short: "Arts & Culture", category: "Arts & Culture" },
  { slug: "creative", label: "Creative events", short: "Creative", category: "Creative" },
  { slug: "technology", label: "Technology events", short: "Technology", category: "Technology" },
  { slug: "business", label: "Business events", short: "Business", category: "Business" },
  { slug: "networking", label: "Networking events", short: "Networking", category: "Networking" },
  { slug: "food-and-drink", label: "Food and drink events", short: "Food & Drink", category: "Food & Drink" },
  { slug: "sports", label: "Sports events", short: "Sports", category: "Sports" },
  { slug: "education", label: "Education events", short: "Education", category: "Education" },
  { slug: "health-and-wellness", label: "Health and wellness events", short: "Health & Wellness", category: "Health & Wellness" },
];

export const filterBySlug = (slug: string) => LANDING_FILTERS.find((f) => f.slug === slug);

/** The calendar day of a moment in a zone, as YYYY-MM-DD. */
export function dayIn(timeZone: string, at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

const shiftDay = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Saturday and Sunday of the coming weekend in the city's own zone. On a Sunday
 *  it is that day alone, so the range never starts in the past. Same rule as
 *  weekendRange() in date-range.ts, which works in the browser's zone. */
export function weekendIn(timeZone: string, now: Date): [string, string] {
  const today = dayIn(timeZone, now);
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  const sunday = shiftDay(today, (7 - dow) % 7);
  return [dow === 0 ? today : shiftDay(sunday, -1), sunday];
}

/** ⚠️ An imported listing's price is 0 because it is UNKNOWN, not because entry
 *  is free. Only NewFind's own events have a price we can vouch for. */
export const isConfirmedFree = (event: Event) => !isExternalEvent(event) && Number(event.price) === 0;

export function applyFilter(events: Event[], filter: LandingFilter | undefined, city: LandingCity, now: Date): Event[] {
  if (!filter) return events;
  if (filter.category) return events.filter((e) => e.category.toLowerCase() === filter.category!.toLowerCase());
  if (filter.slug === "free") return events.filter(isConfirmedFree);
  const [from, to] = weekendIn(city.timezone, now);
  const start = (e: Event) => dayIn(city.timezone, new Date(e.start_date));
  const end = (e: Event) => dayIn(city.timezone, new Date(e.end_date || e.start_date));
  const during = events.filter((e) => start(e) <= to && end(e) >= from);
  // One-off weekend events first, then what was already running.
  return [...during.filter((e) => start(e) >= from), ...during.filter((e) => start(e) < from)];
}

export const isIndexable = (count: number, filter?: LandingFilter) =>
  count >= (filter ? MIN_FILTER_EVENTS : MIN_CITY_EVENTS);

export const landingPath = (city: LandingCity, filter?: LandingFilter) =>
  `/events/${city.slug}${filter ? `/${filter.slug}` : ""}`;

/** The nearest city page, when the event is within its radius. */
export function landingCityFor(event: Event): LandingCity | undefined {
  const loc = event.location as Record<string, unknown> | undefined;
  const lat = Number(loc?.latitude), lng = Number(loc?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return undefined;
  const rad = Math.PI / 180;
  const km = (c: LandingCity) => {
    const a = Math.sin(((c.lat - lat) * rad) / 2) ** 2 +
      Math.cos(lat * rad) * Math.cos(c.lat * rad) * Math.sin(((c.lng - lng) * rad) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(a));
  };
  return LANDING_CITIES.map((c) => ({ c, d: km(c) })).filter((x) => x.d <= LANDING_RADIUS_KM).sort((a, b) => a.d - b.d)[0]?.c;
}

// Feeds write city names in capitals, and OpenAgenda in French.
const ENGLISH_CITY: Record<string, string> = {
  londres: "London", bruxelles: "Brussels", lisbonne: "Lisbon", "genève": "Geneva", barcelone: "Barcelona",
  bergame: "Bergamo", anvers: "Antwerp", gand: "Ghent", napoli: "Naples", milano: "Milan", roma: "Rome", torino: "Turin",
};
/** A feed's city name as an English reader expects it. */
export function cityName(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const name = raw.trim();
  const known = ENGLISH_CITY[name.toLowerCase()];
  if (known) return known;
  if (name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase())
    .replace(/-(Sur|Les|Le|La|En|De)-/g, (m) => m.toLowerCase());
}
