// "At a glance" + "Also on around then" on /event/[id]: what NewFind adds to a
// listing whose own text is the source site's. Server-rendered plain facts taken
// from the listing, in the reader's language whatever the listing is in; nothing here
// is guessed, so a missing field simply drops its sentence.
import { Fragment, type ComponentProps } from "react";
import Link from "next/link";
import { isOnlineEvent, type Event } from "@eventmind/types";
import { EventLinkList } from "@/components/EventLinkList";
import { externalProviderName, isExternalEvent } from "@/lib/external-events";
import { T } from "@/lib/i18n";
import { cityName, dayIn, landingCityFor, landingPath } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";

const MAX_SAME_DAY = 5;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

type Sentence = { text: string; vars?: ComponentProps<typeof T>["vars"] };

export function glance(event: Event, now: Date): Sentence[] {
  const zone = event.timezone || "UTC";
  const loc = event.location as Record<string, unknown> | undefined;
  const place = [...new Set([text(loc?.name), cityName(loc?.city)].filter(Boolean))].join(", ");
  const start = new Date(event.start_date), end = new Date(event.end_date || event.start_date);
  const day = (d: Date) => ({ iso: d.toISOString(), en: "en-GB", weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: zone }) as const;
  const time = (d: Date) => ({ iso: d.toISOString(), en: "en-GB", hour: "2-digit", minute: "2-digit", timeZone: zone }) as const;
  const ended = end.getTime() < now.getTime();
  const several = dayIn(zone, start) !== dayIn(zone, end);
  const online = isOnlineEvent(event) && event.event_type?.toLowerCase() === "online";
  const provider = externalProviderName(event);
  const organiser = text(event.organization_name);
  const language = text(event.language);
  const when = several ? { place, from: day(start), to: day(end) } : { place, day: day(start), time: time(start) };

  // Whole sentences, one per case, because word order differs between languages.
  const WHERE = online ? "online" : place ? "at {place}" : "";
  const spoken = `This event ${ended ? "took" : "takes"} place ${WHERE ? `${WHERE}, ` : ""}${several ? "from {from} to {to}" : "on {day} at {time} local time"}.`;

  const sentences: (Sentence | false | undefined | "")[] = [
    { text: spoken, vars: when },
    organiser && { text: "It is organised by {organiser}.", vars: { organiser } },
    language && language !== "English" && { text: "The original listing is in {language}, so check the language of the event itself before you go.", vars: { language: { tr: language } } },
    isExternalEvent(event)
      ? { text: "NewFind does not sell tickets for it: see {provider} for the price and availability.", vars: { provider } }
      : Number(event.price) === 0 && { text: "Admission is free, booked on NewFind." },
  ];
  return sentences.filter((s): s is Sentence => !!s);
}

export async function EventContext({ event }: { event: Event }) {
  const now = new Date();
  const city = landingCityFor(event);
  const ended = new Date(event.end_date || event.start_date).getTime() < now.getTime();
  const start = new Date(event.start_date);

  // An addition to the page, never a reason for it to fail.
  const nearby = city ? await cityEvents(city.slug).catch(() => []) : [];
  const day = city && dayIn(city.timezone, ended || start < now ? now : start);
  const sameDay = nearby
    .filter((e) => String(e.id) !== String(event.id) && dayIn(city!.timezone, new Date(e.start_date)) === day)
    .slice(0, MAX_SAME_DAY);

  return (
    <div className="mt-8 flex flex-col gap-3" style={{ color: "var(--brand-text)" }}>
      <h2 className="text-subhead font-bold"><T>At a glance</T></h2>
      {ended && <p className="text-body font-bold"><T>This event has ended.</T></p>}
      <p className="text-body leading-relaxed">{glance(event, now).map((s) => <Fragment key={s.text}><T vars={s.vars}>{s.text}</T>{" "}</Fragment>)}</p>
      {sameDay.length > 0 && (
        <>
          <h2 className="mt-5 text-subhead font-bold"><T vars={{ city: { tr: city!.name } }}>{ended || start < now ? "Starting today around {city}" : "Also on that day around {city}"}</T></h2>
          <EventLinkList events={sameDay} />
        </>
      )}
      {city && <p className="text-body"><Link className="underline" href={landingPath(city)}><T vars={{ city: { tr: city.name } }}>{"All upcoming events in {city}"}</T></Link></p>}
    </div>
  );
}
