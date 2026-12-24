// A compact list of events as text links: date, title, venue. Server-rendered,
// and the dates follow `locale` where the page has its own language (the French and
// Dutch Brussels pages), otherwise the language picked in the navbar.
import Link from "next/link";
import type { Event } from "@eventmind/types";
import { T } from "@/lib/i18n";
import { cityName } from "@/lib/landing";

const WHEN = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } as const;

export function EventLinkList({ events, locale }: { events: Event[]; locale?: string }) {
  return (
    <ul className="flex flex-col">
      {events.map((e) => {
        const loc = e.location as Record<string, unknown> | undefined;
        const place = [typeof loc?.name === "string" ? loc.name.trim() : "", cityName(loc?.city)].filter(Boolean);
        return (
          <li key={e.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6" style={{ borderBottom: "1px solid var(--brand-border)" }}>
            <time dateTime={e.start_date} className="text-small shrink-0 sm:w-56" style={{ color: "var(--brand-hint)" }}>
              {locale
                ? new Date(e.start_date).toLocaleString(locale, { ...WHEN, timeZone: e.timezone || "UTC" })
                : <T vars={{ when: { iso: e.start_date, en: "en-GB", ...WHEN, timeZone: e.timezone || "UTC" } }}>{"{when}"}</T>}
            </time>
            <div className="min-w-0">
              <Link href={`/event/${e.id}`} className="text-body font-bold underline break-words" style={{ color: "var(--brand-text)" }}>{e.title}</Link>
              <p className="text-small break-words" style={{ color: "var(--brand-hint)" }}>{[...new Set(place)].join(", ")}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
