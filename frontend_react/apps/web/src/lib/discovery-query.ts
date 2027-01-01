// The searches behind home and Explore as a first-time visitor sees them. Both
// the client page and its server wrapper import these, so the data the server
// sends lands under the exact key the page then reads. ⚠️ If the two drift apart
// nothing breaks visibly: the page just loads empty again and crawlers see no events.
import type { EventSearchParams } from "@eventmind/api";
import { EVENT_FORMATS } from "@eventmind/types";
import type { City } from "@eventmind/store";

/** How far home and Explore look around the selected city by default. */
export const DISCOVERY_RADIUS_KM = 100;

/** The widest search the API allows, offered when a city has nothing nearby. */
export const MAX_RADIUS_KM = 250;

/** The one-tap "search wider" step, or null when the search is already at its widest. */
export function widerRadius(radius: number, hasResults: boolean): number | null {
  if (radius >= MAX_RADIUS_KM) return null;
  return hasResults && radius < 100 ? 100 : MAX_RADIUS_KM;
}

type Place = Pick<City, "name" | "lat" | "lng">;

export const homeCityKey = (city: Place, category?: string) => category
  ? ["events", city.name, city.lat, city.lng, category] as const
  : ["events", city.name, city.lat, city.lng] as const;
// event_type keeps the city row to events you can physically attend (In-Person
// + Hybrid). The geo radius alone is not enough: online events sit at lat/lng
// 0,0 in real mode, but dummy mode ignores geo entirely, so without this the
// online events would leak into the city row there.
// Nearest first: 100 km reaches into neighbouring cities, and the row shows only
// the first few, so without the sort it can open on a town in another country.
export const homeCityParams = (city: Place, category?: string): EventSearchParams => ({
  event_type: EVENT_FORMATS.inPerson, lat: city.lat, lng: city.lng, radius: DISCOVERY_RADIUS_KM, sort: "distance",
  ...(category ? { category } : {}),
});

export const HOME_ONLINE_KEY = ["events", "online"] as const;
export const HOME_ONLINE_PARAMS: EventSearchParams = { event_type: EVENT_FORMATS.online, limit: 24 };
