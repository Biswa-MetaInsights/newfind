// The French and Dutch Brussels pages. The listings keep their original
// language; everything around them is translated (lib/landing-translations.ts).
import type { Metadata } from "next";
import Link from "next/link";
import { EventLinkList } from "@/components/EventLinkList";
import { PublicPage } from "@/components/PublicPage";
import { applyFilter, cityBySlug, filterBySlug, isIndexable, MAX_LISTED } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";
import { BRUSSELS_LANGUAGES, BRUSSELS_TRANSLATIONS } from "@/lib/landing-translations";
import { eventListJsonLd, jsonLd, pageMetadata } from "@/lib/seo";

const copyFor = (lang: "fr" | "nl") => BRUSSELS_TRANSLATIONS.find((t) => t.lang === lang)!;

export async function brusselsMetadata(lang: "fr" | "nl"): Promise<Metadata> {
  const t = copyFor(lang);
  const events = await cityEvents("brussels");
  return pageMetadata({ title: t.title, description: t.description, path: t.path, index: isIndexable(events.length), languages: BRUSSELS_LANGUAGES });
}

export async function BrusselsTranslated({ lang }: { lang: "fr" | "nl" }) {
  const t = copyFor(lang);
  const city = cityBySlug("brussels")!;
  const events = await cityEvents(city.slug);
  const weekend = applyFilter(events, filterBySlug("this-weekend"), city, new Date());
  const listed = events.slice(0, MAX_LISTED);
  const h2 = "mt-8 mb-2 text-subhead font-bold";
  return (
    <PublicPage heading={t.heading} intro={t.intro(events.length)} lang={t.lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(eventListJsonLd(t.heading, [{ name: t.heading, path: t.path }], listed)) }} />
      <h2 className={h2} style={{ color: "var(--brand-text)" }}>{t.weekendHeading}</h2>
      {weekend.length
        ? <EventLinkList events={weekend} locale={t.dateLocale} />
        : <p className="text-body" style={{ color: "var(--brand-hint)" }}>{t.weekendEmpty}</p>}
      <h2 className={h2} style={{ color: "var(--brand-text)" }}>{t.allHeading}</h2>
      <EventLinkList events={listed} locale={t.dateLocale} />
      <p className="mt-6 text-body"><Link className="underline" style={{ color: "var(--brand-text)" }} href="/events/brussels" hrefLang="en">{t.explore}</Link></p>
    </PublicPage>
  );
}
