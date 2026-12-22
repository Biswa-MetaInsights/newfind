// An event. The page itself is event-client.tsx; this server half puts the event
// in the HTML. The client still refetches on load, so what a visitor acts on
// (places left, cancelled) is never the cached copy.
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { EventContext } from "@/components/EventContext";
import { getEventForPage } from "@/lib/event-server";
import { EventDetailPage } from "./event-client";

export const revalidate = 300;
/** Built on first visit, then reused: the catalogue is too big to pre-build. */
export const generateStaticParams = () => [];

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEventForPage(id);
  const client = new QueryClient();
  if (event) client.setQueryData(["event", id], event);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <EventDetailPage id={id} context={event && <EventContext event={event} />} />
    </HydrationBoundary>
  );
}
