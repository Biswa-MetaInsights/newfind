// Home. The page itself is home-client.tsx; this server half fetches the two
// default event rows so the HTML already contains listings and links.
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { DEFAULT_CITY } from "@eventmind/store";
import { eventsSource } from "@/lib/data-source";
import { HOME_ONLINE_KEY, HOME_ONLINE_PARAMS, homeCityKey, homeCityParams } from "@/lib/discovery-query";
import { listFields, orLastGood } from "@/lib/event-server";
import { pageMetadata } from "@/lib/seo";
import { HomePage } from "./home-client";
import { metadata as site } from "./layout";

export const revalidate = 1800;
export const metadata = pageMetadata({ title: site.title as string, description: site.description as string, path: "/" });

export default async function Page() {
  const loaded = await orLastGood(async () => {
    const [city, online, count] = await Promise.all([
      eventsSource.search(homeCityParams(DEFAULT_CITY)),
      eventsSource.search(HOME_ONLINE_PARAMS),
      eventsSource.count(),
    ]);
    return { city: city.data.map(listFields), online: online.data.map(listFields), total: count.data.count };
  }, null);

  const client = new QueryClient();
  if (loaded) {
    client.setQueryData(homeCityKey(DEFAULT_CITY), loaded.city);
    client.setQueryData(HOME_ONLINE_KEY, loaded.online);
  }
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <HomePage totalEvents={loaded?.total} />
    </HydrationBoundary>
  );
}
