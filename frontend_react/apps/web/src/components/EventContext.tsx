// "At a glance" + "Also on around then" on /event/[id]: what NewFind adds to a
// listing whose own text is the source site's. Server-rendered plain facts taken
// from the listing, in English whatever language the listing is in; nothing here
// is guessed, so a missing field simply drops its sentence.
import Link from "next/link";
import { isOnlineEvent, type Event } from "@eventmind/types";
import { EventLinkList } from "@/components/EventLinkList";
import { externalProviderName, isExternalEvent } from "@/lib/external-events";
import { cityName, dayIn, landingCityFor, landingPath } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";

const MAX_SAME_DAY = 5;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function glance(event: Event, now: Date): string[] {
  const zone = event.timezone || "UTC";
  const loc = event.location as Record<string, unknown> | undefined;
  const place = [text(loc?.name), cityName(loc?.city)].filter(Boolean);
  const start = new Date(event.start_date), end = new Date(event.end_date || event.start_date);
  const day = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: zone });
  const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone });
  const ended = end.getTime() < now.getTime();
  const several = dayIn(zone, start) !== dayIn(zone, end);
  const where = isOnlineEvent(event) && event.event_type?.toLowerCase() === "online" ? "online" : place.length ? `at ${[...new Set(place)].join(", ")}` : "";
  const provider = externalProviderName(event);

  return [
    `This event ${ended ? "took" : "takes"} place ${where ? `${where}, ` : ""}${several ? `from ${day(start)} to ${day(end)}` : `on ${day(start)} at ${time(start)} local time`}.`,
    text(event.organization_name) && `It is organised by ${text(event.organization_name)}.`,
    text(event.language) && event.language !== "English" && `The original listing is in ${event.language}, so check the language of the event itself before you go.`,
    isExternalEvent(event)
      ? `NewFind does not sell tickets for it: see ${provider} for the price and availability.`
      : Number(event.price) === 0 && "Admission is free, booked on NewFind.",
  ].filter((s): s is string => !!s);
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
      <h2 className="text-subhead font-bold">At a glance</h2>
      {ended && <p className="text-body font-bold">This event has ended.</p>}
      <p className="text-body leading-relaxed">{glance(event, now).join(" ")}</p>
      {sameDay.length > 0 && (
        <>
          <h2 className="mt-5 text-subhead font-bold">{ended || start < now ? "Starting today" : "Also on that day"} around {city!.name}</h2>
          <EventLinkList events={sameDay} />
        </>
      )}
      {city && <p className="text-body"><Link className="underline" href={landingPath(city)}>All upcoming events in {city.name}</Link></p>}
    </div>
  );
}
