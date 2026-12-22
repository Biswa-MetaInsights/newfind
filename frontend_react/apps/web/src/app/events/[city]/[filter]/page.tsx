import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventLanding, landingHeading } from "@/components/EventLanding";
import { applyFilter, cityBySlug, filterBySlug, isIndexable, landingPath } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 1800;
// Generated on the first visit, then cached. ⚠️ Do not list the cities here: the
// build would read the API for every page at once, past its 60-a-minute limit,
// and publish whatever failed as an empty page.
export const generateStaticParams = () => [];

type Props = { params: Promise<{ city: string; filter: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  const city = cityBySlug(p.city), filter = filterBySlug(p.filter);
  if (!city || !filter) return {};
  const count = applyFilter(await cityEvents(city.slug), filter, city, new Date()).length;
  const heading = landingHeading(city, filter);
  return pageMetadata({
    title: `${heading} · NewFind`,
    description: `${heading}: dates, times and venues in and around ${city.name}, gathered in one place and updated through the day. Free to browse.`,
    path: landingPath(city, filter),
    index: isIndexable(count, filter),
  });
}

export default async function CityFilterPage({ params }: Props) {
  const p = await params;
  const city = cityBySlug(p.city), filter = filterBySlug(p.filter);
  if (!city || !filter) notFound();
  return <EventLanding city={city} filter={filter} all={await cityEvents(city.slug)} now={new Date()} />;
}
