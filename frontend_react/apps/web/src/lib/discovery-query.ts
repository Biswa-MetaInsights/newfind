// The searches behind home and Explore as a first-time visitor sees them. Both
// the client page and its server wrapper import these, so the data the server
// sends lands under the exact key the page then reads. ⚠️ If the two drift apart
// nothing breaks visibly: the page just loads empty again and crawlers see no events.
import type { EventSearchParams } from "@eventmind/api";
import { EVENT_FORMATS } from "@eventmind/types";
import type { City } from "@eventmind/store";

/** International discovery includes events across borders within 200 km. */
export const DISCOVERY_RADIUS_KM = 200;

type Place = Pick<City, "name" | "lat" | "lng">;

export const homeCityKey = (city: Place) => ["events", city.name, city.lat, city.lng] as const;
// event_type keeps the city row to events you can physically attend (In-Person
// + Hybrid). The geo radius alone is not enough: online events sit at lat/lng
// 0,0 in real mode, but dummy mode ignores geo entirely, so without this the
// online events would leak into the city row there.
export const homeCityParams = (city: Place): EventSearchParams => ({
  event_type: EVENT_FORMATS.inPerson, lat: city.lat, lng: city.lng, radius: DISCOVERY_RADIUS_KM,
});

export const HOME_ONLINE_KEY = ["events", "online"] as const;
export const HOME_ONLINE_PARAMS: EventSearchParams = { event_type: EVENT_FORMATS.online, limit: 24 };
