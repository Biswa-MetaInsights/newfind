"use client";

// Admin console → Events. Remove hides an event from everyone but its organiser,
// stops new bookings and locks it against edits; Restore puts it back exactly as
// it was. Nothing is deleted. Server: backend/services/event/app/api/admin.py.

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminEvent } from "@eventmind/api";
import { AdminShell, LoadError, Pager, errorMessage } from "@/components/admin/AdminShell";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { Card, EmptyState, RowAction, TableHead, TableRow, TableScroller, Tabs } from "@/components/organizer/ConsoleUI";
import { inputCls } from "@/components/FormControls";
import { REMOVE_BUTTON } from "@/lib/controls";

type State = "all" | "live" | "removed";
const STATES = [{ key: "all", label: "All" }, { key: "live", label: "Live" }, { key: "removed", label: "Removed" }];
const LIMIT = 25;
const TEMPLATE = "minmax(240px,2fr) 120px 120px 130px 90px 120px";

export default function AdminEventsPage() {
  return (
    <AdminShell title="Events" intro="Every event on NewFind, drafts and private ones included. Removing an event hides it from the site and stops new bookings; you can restore it at any time.">
      <EventList />
    </AdminShell>
  );
}

function EventList() {
  const [q, setQ] = useState("");
  const [state, setState] = useState<State>("all");
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<AdminEvent | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-events", q, state, offset],
    queryFn: () => adminApi.events({ q: q || undefined, state, limit: LIMIT, offset }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
  const removing = !target?.removed_at;
  const moderate = useMutation({
    mutationFn: (reason: string) => adminApi.moderateEvent(target!.id, removing ? "remove" : "restore", reason),
    onSuccess: () => { setTarget(null); queryClient.invalidateQueries({ queryKey: ["admin-events"] }); },
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }}
          placeholder="Search by title" aria-label="Search events by title" className={`${inputCls(false)} max-w-[360px]`} />
        <Tabs items={STATES} active={state} onSelect={(key) => { setState(key as State); setOffset(0); }} />
      </div>
      {isLoading ? <p className="nf-body">Loading…</p>
        : error ? <LoadError error={error} what="events" />
        : !data?.items.length ? <EmptyState title="No events" body="Nothing matches this search." />
        : (
          <Card padded={false}>
            <TableScroller minWidth={900}>
              <TableHead template={TEMPLATE} columns={["Event", "Status", "Source", "Starts", "Tickets", ""]} />
              {data.items.map((event) => (
                <TableRow key={event.id} template={TEMPLATE}>
                  <div className="min-w-0">
                    <Link href={`/event/${event.id}`} className="nf-body font-semibold break-words hover:underline" style={{ color: "var(--brand-text)" }}>{event.title}</Link>
                    {event.removed_at && (
                      <p className="nf-meta break-words" style={{ color: "var(--brand-terracotta)" }}>Removed: {event.removed_reason}</p>
                    )}
                  </div>
                  <span className="nf-meta">{event.status.replace("_", " ")}{event.visibility === "private" ? " · private" : ""}</span>
                  <span className="nf-meta">{event.source}</span>
                  <span className="nf-meta">{new Date(event.start_date).toLocaleDateString()}</span>
                  <span className="nf-meta">{event.tickets_sold}/{event.capacity}</span>
                  <div className="flex justify-end">
                    {event.removed_at ? (
                      <RowAction onClick={() => { moderate.reset(); setTarget(event); }}>Restore</RowAction>
                    ) : (
                      <button type="button" onClick={() => { moderate.reset(); setTarget(event); }}
                        className={`${REMOVE_BUTTON} rounded-lg px-3.5 py-1.5 text-[17px] font-semibold whitespace-nowrap`}>
                        Remove
                      </button>
                    )}
                  </div>
                </TableRow>
              ))}
            </TableScroller>
          </Card>
        )}
      {data && <Pager offset={offset} limit={LIMIT} total={data.total} onChange={setOffset} />}
      <ReasonDialog
        key={target?.id ?? "closed"}
        open={!!target}
        title={removing ? "Remove this event?" : "Restore this event?"}
        summary={target && (removing ? (
          <>
            <strong>{target.title}</strong> will disappear from search, the homepage and its own page for everyone except its organiser, and no one can book it.
            {target.tickets_sold > 0 && <> <strong>{target.tickets_sold} people already hold tickets</strong>; they keep them, and you should tell them what happens next.</>}
          </>
        ) : (
          <><strong>{target.title}</strong> will be visible and bookable again, exactly as it was before it was removed.</>
        ))}
        confirmLabel={removing ? "Remove event" : "Restore event"}
        destructive={removing}
        pending={moderate.isPending}
        error={moderate.isError ? errorMessage(moderate.error) : undefined}
        onConfirm={(reason) => moderate.mutate(reason)}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
