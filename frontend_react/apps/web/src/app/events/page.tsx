import Link from "next/link";
import { PublicPage } from "@/components/PublicPage";
import { T } from "@/lib/i18n";
import { LANDING_CITIES, landingPath } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 1800;
export const metadata = pageMetadata({
  title: "Events by city: Brussels, London, Paris and more · NewFind",
  description: "Pick a city and see what is on: upcoming events in Brussels, Geneva, Lille, Luxembourg, London, Paris, Helsinki and more. Free to browse.",
  path: "/events",
});

export default async function EventsByCityPage() {
  const cities = await Promise.all(LANDING_CITIES.map(async (city) => ({ city, count: (await cityEvents(city.slug)).length })));
  return (
    <PublicPage
      heading={<T>Events by city</T>}
      intro={[<T key="intro">Choose a city to see what is coming up there and nearby, from this weekend to the months ahead. Looking for something online, or further away? Explore searches every listing on NewFind.</T>]}
    >
      <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {cities.map(({ city, count }) => (
          <li key={city.slug}>
            <Link
              href={landingPath(city)}
              className="flex h-full flex-col gap-1 rounded-lg border-2 border-transparent bg-[var(--brand-surface)] p-4 transition-colors hover:border-[var(--brand-green)]"
              style={{ color: "var(--brand-text)" }}
            >
              <h2 className="text-title font-bold"><T>{city.name}</T></h2>
              <span className="text-body"><T>{city.country}</T>{count > 0 && <> · <T vars={{ n: count }}>{count === 1 ? "{n} upcoming event" : "{n} upcoming events"}</T></>}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-body"><Link className="underline" href="/explore" style={{ color: "var(--brand-text)" }}><T>Explore all events</T></Link></p>
    </PublicPage>
  );
}
