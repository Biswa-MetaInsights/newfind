// Explore. The page itself is explore-client.tsx and reads its filters from the
// URL, which a static page cannot do on the server: Next sends the Suspense
// fallback in the HTML instead. So the fallback is a real list of upcoming
// events, which is what a crawler (or a slow phone) gets first.
import { TranslatedNav } from "@/components/TranslatedNav";
import { T } from "@/lib/i18n";
import { Suspense } from "react";
import Link from "next/link";
import { DEFAULT_CITY } from "@eventmind/store";
import { EventCardGrid } from "@/components/EventCardGrid";
import { LINK_CHIP, PublicPage } from "@/components/PublicPage";
import { toCarouselEvent } from "@/lib/card-adapters";
import { eventsSource } from "@/lib/data-source";
import { DISCOVERY_RADIUS_KM } from "@/lib/discovery-query";
import { listFields, orLastGood } from "@/lib/event-server";
import { LANDING_CITIES, landingPath } from "@/lib/landing";
import { pageMetadata } from "@/lib/seo";
import { ExploreContent } from "./explore-client";

export const revalidate = 1800;
export const metadata = pageMetadata({
  title: "Explore events near you · NewFind",
  description: "Browse upcoming online and in-person events across Europe by city, date and category: concerts, exhibitions, workshops, networking and more. Free to browse.",
  path: "/explore",
});

export default async function ExplorePage() {
  const events = await orLastGood(async () => {
    const { data } = await eventsSource.search({
      lat: DEFAULT_CITY.lat, lng: DEFAULT_CITY.lng, radius: DISCOVERY_RADIUS_KM, sort: "distance", limit: 24,
    });
    return data.map(listFields);
  }, []);

  return (
    <Suspense
      fallback={
        <PublicPage heading={<T>Explore</T>} intro={[<T key="intro">Discover events near you or across the world</T>]}>
          <TranslatedNav label="Events by city" className="my-6 flex flex-wrap gap-2">
            {LANDING_CITIES.map((c) => <Link key={c.slug} href={landingPath(c)} className={LINK_CHIP}><T>{c.name}</T></Link>)}
          </TranslatedNav>
          <EventCardGrid events={events.map(toCarouselEvent)} />
        </PublicPage>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}
