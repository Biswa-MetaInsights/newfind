import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventLanding, landingHeading } from "@/components/EventLanding";
import { applyFilter, cityBySlug, filterBySlug, isIndexable, LANDING_CITIES, LANDING_FILTERS, landingPath } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 1800;
export const dynamicParams = false;
export const generateStaticParams = () =>
  LANDING_CITIES.flatMap((c) => LANDING_FILTERS.map((f) => ({ city: c.slug, filter: f.slug })));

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
