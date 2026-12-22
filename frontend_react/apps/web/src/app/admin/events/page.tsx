"use client";

// Admin console → Events. Delete ARCHIVES: the event is kept, marked deleted and
// hidden everywhere (its organiser included); an upcoming one is cancelled and
// its ticket holders are emailed. Restore un-archives the record, still
// cancelled. Server: backend/services/event/app/api/admin.py.

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminEvent } from "@eventmind/api";
import { AdminShell, LoadError, Pager, errorMessage } from "@/components/admin/AdminShell";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { Card, EmptyState, RowAction, TableHead, TableRow, TableScroller, Tabs } from "@/components/organizer/ConsoleUI";
import { inputCls } from "@/components/FormControls";
import { REMOVE_BUTTON } from "@/lib/controls";

type State = "all" | "live" | "deleted";
const STATES = [{ key: "all", label: "All" }, { key: "live", label: "Live" }, { key: "deleted", label: "Deleted" }];
const LIMIT = 25;
const TEMPLATE = "minmax(240px,2fr) 120px 120px 130px 90px 120px";

export default function AdminEventsPage() {
  return (
    <AdminShell title="Events" intro="Every event on NewFind, drafts, private and deleted ones included. Deleting archives an event: it disappears from the site, is cancelled, and its ticket holders get an email. Deleted events stay here and can be restored.">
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
  const deleting = !target?.deleted_at;
  const moderate = useMutation({
    mutationFn: (reason: string) => adminApi.moderateEvent(target!.id, deleting ? "delete" : "restore", reason),
    onSuccess: () => { setTarget(null); queryClient.invalidateQueries({ queryKey: ["admin-events"] }); },
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }}
          placeholder="Search by title" aria-label="Search events by title" className={`${inputCls(false)} max-w-[360px]`} />
        <Tabs items={STATES} active={state} onSelect={(key) => { setState(key as State); setOffset(0); }} />
      </div>
      {isLoading ? <p className="text-body">Loading…</p>
        : error ? <LoadError error={error} what="events" />
        : !data?.items.length ? <EmptyState title="No events" body="Nothing matches this search." />
        : (
          <Card padded={false}>
            <TableScroller minWidth={900}>
              <TableHead template={TEMPLATE} columns={["Event", "Status", "Source", "Starts", "Tickets", ""]} />
              {data.items.map((event) => (
                <TableRow key={event.id} template={TEMPLATE}>
                  <div className="min-w-0">
                    <Link href={`/event/${event.id}`} className="text-body font-semibold break-words hover:underline" style={{ color: "var(--brand-text)" }}>{event.title}</Link>
                    {event.deleted_at && (
                      <p className="text-meta break-words" style={{ color: "var(--brand-terracotta)" }}>Deleted: {event.deleted_reason}</p>
                    )}
                  </div>
                  <span className="text-meta">{event.status.replace("_", " ")}{event.visibility === "private" ? " · private" : ""}</span>
                  <span className="text-meta">{event.source}</span>
                  <span className="text-meta">{new Date(event.start_date).toLocaleDateString()}</span>
                  <span className="text-meta">{event.tickets_sold}/{event.capacity}</span>
                  <div className="flex justify-end">
                    {event.deleted_at ? (
                      <RowAction onClick={() => { moderate.reset(); setTarget(event); }}>Restore</RowAction>
                    ) : (
                      <button type="button" onClick={() => { moderate.reset(); setTarget(event); }}
                        className={`${REMOVE_BUTTON} rounded-lg px-3.5 py-1.5 text-[17px] font-semibold whitespace-nowrap`}>
                        Delete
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
        title={deleting ? "Delete this event?" : "Restore this event?"}
        summary={target && (deleting ? (
          <>
            <strong>{target.title}</strong> will be archived: it disappears from search, the homepage, its own page and its organiser&apos;s console, and no one can book it.
            {["published", "registration_closed"].includes(target.status) && new Date(target.start_date) > new Date()
              ? target.tickets_sold > 0
                ? <> It will be cancelled, and <strong>{target.tickets_sold} ticket {target.tickets_sold === 1 ? "holder gets" : "holders get"} an email</strong> saying so.</>
                : <> It will be cancelled. Nobody holds a ticket yet.</>
              : null}
          </>
        ) : (
          <>
            <strong>{target.title}</strong> comes back for its organiser and on its own page.
            {target.status === "cancelled" && <> It stays <strong>cancelled</strong>, because its ticket holders were already told it was, so it won&apos;t reappear in search or take bookings.</>}
          </>
        ))}
        confirmLabel={deleting ? "Delete event" : "Restore event"}
        destructive={deleting}
        pending={moderate.isPending}
        error={moderate.isError ? errorMessage(moderate.error) : undefined}
        onConfirm={(reason) => moderate.mutate(reason)}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
