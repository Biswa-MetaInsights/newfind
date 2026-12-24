// A city page (/events/<city>) or one of its filters. Server-rendered: every
// listing link and all the copy is in the HTML a search engine receives.
import Link from "next/link";
import type { Event } from "@eventmind/types";
import { EventCardGrid } from "@/components/EventCardGrid";
import { LINK_CHIP, PublicPage } from "@/components/PublicPage";
import { TranslatedNav } from "@/components/TranslatedNav";
import { toCarouselEvent } from "@/lib/card-adapters";
import { exploreHref } from "@/lib/explore-href";
import {
  applyFilter, isIndexable, LANDING_CITIES, LANDING_FILTERS, LANDING_RADIUS_KM, landingPath, MAX_LISTED,
  type LandingCity, type LandingFilter,
} from "@/lib/landing";
import { BRUSSELS_TRANSLATIONS } from "@/lib/landing-translations";
import { T } from "@/lib/i18n";
import { eventListJsonLd, jsonLd } from "@/lib/seo";
import { NEWSLETTER_URL } from "@/lib/site-flags";

export const landingHeading = (city: LandingCity, filter?: LandingFilter) =>
  filter ? `${filter.label} in ${city.name}` : `Events in ${city.name}`;

export function EventLanding({ city, filter, all, now }: { city: LandingCity; filter?: LandingFilter; all: Event[]; now: Date }) {
  const events = applyFilter(all, filter, city, now);
  const listed = events.slice(0, MAX_LISTED);
  const heading = landingHeading(city, filter);
  // The furthest start date, so the page says how far ahead it looks.
  const last = events.reduce((max, e) => (e.start_date > max ? e.start_date : max), "");

  const cityVar = { tr: city.name };
  const n = events.length;
  const upcoming = n === 1 ? "{n} upcoming event" : "{n} upcoming events";
  const where = "in and around {city}, within {km} km of the centre";
  const until = filter?.slug === "this-weekend" ? ", on Saturday or Sunday" : ", with dates up to {last}";
  const intro = [
    n === 0
      ? <T key="none" vars={{ city: cityVar }}>{"Nothing is listed here right now. See everything coming up in {city} instead, or check back soon: this page updates through the day."}</T>
      : <T key="count" vars={{ n, city: cityVar, km: LANDING_RADIUS_KM, last: { iso: last, en: "en-GB", day: "numeric", month: "long", timeZone: city.timezone } }}>{`${upcoming} ${where}${until}. Free to browse, no account needed.`}</T>,
    <T key="note">{city.note}</T>,
    <T key="source">Listings come from organisers and from open public calendars. An imported listing links to its original page, which is the place to check the price, the language and whether places are left.</T>,
  ];

  // Only link a filter that has something behind it.
  const filters = LANDING_FILTERS.filter((f) => f.slug === filter?.slug || isIndexable(applyFilter(all, f, city, now).length, f));
  const crumbs = [
    { name: "Events", path: "/events" },
    { name: city.name, path: landingPath(city) },
    ...(filter ? [{ name: filter.short, path: landingPath(city, filter) }] : []),
  ];

  return (
    <PublicPage heading={<T vars={{ city: cityVar }}>{filter ? `${filter.label} in {city}` : "Events in {city}"}</T>} intro={intro}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(eventListJsonLd(heading, crumbs, listed)) }} />

      <TranslatedNav label="{city} events by type" vars={{ city: cityVar }} className="mt-6 flex flex-wrap gap-2">
        <Link href={landingPath(city)} aria-current={filter ? undefined : "page"} className={LINK_CHIP}><T>All events</T></Link>
        {filters.map((f) => (
          <Link key={f.slug} href={landingPath(city, f)} aria-current={f.slug === filter?.slug ? "page" : undefined} className={LINK_CHIP}><T>{f.short}</T></Link>
        ))}
      </TranslatedNav>

      <div className="mt-6"><EventCardGrid events={listed.map(toCarouselEvent)} /></div>

      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-body" style={{ color: "var(--brand-text)" }}>
        <Link className="underline" href={exploreHref("events", city.name, city.lat, city.lng)}><T vars={{ city: cityVar }}>{"Search and filter events near {city}"}</T></Link>
        <a className="underline" href={`${landingPath(city)}/feed.xml`}><T vars={{ city: cityVar }}>{"Follow new {city} events by RSS"}</T></a>
        {NEWSLETTER_URL && <a className="underline" href={NEWSLETTER_URL} target="_blank" rel="noopener noreferrer"><T>Get the weekly email</T></a>}
        {city.slug === "brussels" && BRUSSELS_TRANSLATIONS.map((t) => (
          <Link key={t.lang} className="underline" href={t.path} hrefLang={t.lang} lang={t.lang}>{t.heading}</Link>
        ))}
      </div>

      <h2 className="mt-10 text-subhead font-bold" style={{ color: "var(--brand-text)" }}><T>Events in other cities</T></h2>
      <TranslatedNav label="Other cities" className="mt-4 flex flex-wrap gap-2">
        {LANDING_CITIES.filter((c) => c.slug !== city.slug).map((c) => (
          <Link key={c.slug} href={landingPath(c)} className={LINK_CHIP}><T>{c.name}</T></Link>
        ))}
      </TranslatedNav>
    </PublicPage>
  );
}
