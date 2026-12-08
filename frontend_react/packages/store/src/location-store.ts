import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface City {
  name: string;
  country: string;
  lat: number;
  lng: number;
  timezone?: string;
}

export const CITIES: City[] = [
  // Launch presets focus on Europe; existing native events are retained.
  // "Online" is a pseudo-city: lat/lng 0,0 matches how online events/communities are
  // stored. When selected, queries switch to category="online" rather than a geo radius.
  { name: "Online",        country: "",   lat: 0,       lng: 0         },
  { name: "London",        country: "GB", lat: 51.5074,  lng: -0.1278   },
  { name: "Paris",         country: "FR", lat: 48.8566,  lng: 2.3522    },
  { name: "Berlin",        country: "DE", lat: 52.5200,  lng: 13.4050   },
  { name: "Amsterdam",     country: "NL", lat: 52.3676,  lng: 4.9041    },
  { name: "Brussels",      country: "BE", lat: 50.8503,  lng: 4.3517    },
  { name: "Luxembourg",    country: "LU", lat: 49.6116,  lng: 6.1319    },
  { name: "Lille",         country: "FR", lat: 50.6292,  lng: 3.0573    },
  { name: "Helsinki",      country: "FI", lat: 60.1699,  lng: 24.9384   },
  { name: "Budapest",      country: "HU", lat: 47.4979,  lng: 19.0402   },
  { name: "Zurich",        country: "CH", lat: 47.3769,  lng: 8.5417    },
];

export const DEFAULT_CITY = CITIES.find((c) => c.name === "Brussels")!;

/** True when the given city is the "Online" pseudo-city. */
export const isOnlineCity = (city: City) => city.name === "Online";

interface LocationState {
  selectedCity: City;
  hasSelectedCity: boolean;
  _hasHydrated: boolean;
  setCity: (city: City) => void;
  setHasHydrated: (v: boolean) => void;
}

export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      selectedCity: DEFAULT_CITY,
      hasSelectedCity: false,
      _hasHydrated: false,
      setCity: (city) => set({ selectedCity: city, hasSelectedCity: true }),
      setHasHydrated: (v) => set({ _hasHydrated: v }),
    }),
    {
      name: "eventmind-location",
      onRehydrateStorage: () => (state) => {
        // Old visitors may have persisted the former New York default without
        // choosing it. Keep explicit choices; use the Benelux default otherwise.
        if (state && !state.hasSelectedCity) state.selectedCity = DEFAULT_CITY;
        state?.setHasHydrated(true);
      },
    }
  )
);
