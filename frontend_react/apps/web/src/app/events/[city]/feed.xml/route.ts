// RSS feed of a city's next events. Feed readers use it directly, and a free
// email tool can turn it into the weekly newsletter without manual work.
import { siteOrigin } from "@/lib/event-server";
import { cityBySlug, landingPath } from "@/lib/landing";
import { cityEvents } from "@/lib/landing-server";
import { locationLabel } from "@/lib/event-media";

export const revalidate = 1800;
// Generated on the first visit, then cached. ⚠️ Do not list the cities here: the
// build would read the API for every page at once, past its 60-a-minute limit,
// and publish whatever failed as an empty page.
export const generateStaticParams = () => [];

const xml = (s: string) =>
  // Control characters are not allowed in XML at all, escaped or not.
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET(_: Request, { params }: { params: Promise<{ city: string }> }) {
  const city = cityBySlug((await params).city);
  if (!city) return new Response("Not found", { status: 404 });
  const origin = siteOrigin();
  const items = (await cityEvents(city.slug)).slice(0, 50).map((e) => {
    const when = new Date(e.start_date).toLocaleString("en-GB", {
      weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: e.timezone || city.timezone,
    });
    const url = `${origin}/event/${e.id}`;
    return `<item><title>${xml(e.title)}</title><link>${url}</link><guid>${url}</guid>` +
      `<description>${xml(`${when}, ${locationLabel(e)}`)}</description>` +
      (e.created_at ? `<pubDate>${new Date(e.created_at).toUTCString()}</pubDate>` : "") + `</item>`;
  });
  const self = `${origin}${landingPath(city)}/feed.xml`;
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>` +
    `<title>Events in ${city.name} · NewFind</title><link>${origin}${landingPath(city)}</link>` +
    `<description>Upcoming events in and around ${city.name}.</description><language>en</language>` +
    `<atom:link href="${self}" rel="self" type="application/rss+xml"/>${items.join("")}</channel></rss>`,
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } },
  );
}
