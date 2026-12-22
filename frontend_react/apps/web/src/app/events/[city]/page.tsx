import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventLanding } from "@/components/EventLanding";
import { cityBySlug, isIndexable, landingPath } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";
import { BRUSSELS_LANGUAGES } from "@/lib/landing-translations";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 1800;
// Generated on the first visit, then cached. ⚠️ Do not list the cities here: the
// build would read the API for every page at once, past its 60-a-minute limit,
// and publish whatever failed as an empty page.
export const generateStaticParams = () => [];

type Props = { params: Promise<{ city: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const city = cityBySlug((await params).city);
  if (!city) return {};
  const events = await cityEvents(city.slug);
  return pageMetadata({
    title: `Events in ${city.name}: what's on now and next · NewFind`,
    description: `See ${events.length} upcoming events in and around ${city.name}: concerts, exhibitions, shows, workshops and more, listed in one place. Free to browse.`,
    path: landingPath(city),
    index: isIndexable(events.length),
    languages: city.slug === "brussels" ? BRUSSELS_LANGUAGES : undefined,
    feed: `${landingPath(city)}/feed.xml`,
  });
}

export default async function CityPage({ params }: Props) {
  const city = cityBySlug((await params).city);
  if (!city) notFound();
  return <EventLanding city={city} all={await cityEvents(city.slug)} now={new Date()} />;
}
