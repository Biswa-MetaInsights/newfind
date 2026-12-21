"use client";

// Admin console → Audit log. Every admin change on the platform, newest first,
// with who made it and why. Read-only: no endpoint edits or deletes an entry.
// Server: backend/services/user/app/api/admin_endpoints.py.

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { adminApi, type AuditEntry } from "@eventmind/api";
import { AdminShell, LoadError, PAGE_BUTTON } from "@/components/admin/AdminShell";
import { Card, EmptyState, TableHead, TableRow, TableScroller, Tabs } from "@/components/organizer/ConsoleUI";

const TYPES = [
  { key: "", label: "Everything" },
  { key: "event", label: "Events" },
  { key: "user", label: "Users" },
  { key: "organizer", label: "Organisers" },
  { key: "content", label: "Site content" },
];
const LIMIT = 50;
const TEMPLATE = "150px 200px 170px minmax(200px,1.4fr) minmax(240px,2fr)";

const ACTIONS: Record<string, string> = {
  "event.delete": "Deleted event",
  "event.restore": "Restored event",
  "user.suspend": "Suspended account",
  "user.reactivate": "Reactivated account",
  "user.delete": "Deleted account",
  "user.restore": "Restored account",
  "organizer.approve": "Approved organiser",
  "organizer.revoke": "Revoked organiser",
  "content.update": "Edited content",
};

function Target({ entry }: { entry: AuditEntry }) {
  const label = String(entry.details.title ?? entry.details.email ?? entry.details.company_name ?? entry.target_id);
  if (entry.target_type === "event") return <Link href={`/event/${entry.target_id}`} className="hover:underline break-words">{label}</Link>;
  return <span className="break-words">{entry.target_type === "content" ? `${entry.target_id} (v${String(entry.details.version ?? "")})` : label}</span>;
}

export default function AdminAuditPage() {
  const [type, setType] = useState("");
  const [page, setPage] = useState(0);
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["admin-audit", type, page],
    queryFn: () => adminApi.audit({ target_type: type || undefined, limit: LIMIT, offset: page * LIMIT }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  return (
    <AdminShell title="Audit log" intro="Every change made in this console, newest first, with who made it and why. Entries can't be edited or deleted.">
      <Tabs items={TYPES} active={type} onSelect={(key) => { setType(key); setPage(0); }} />
      {isLoading ? <p className="text-body">Loading…</p>
        : error ? <LoadError error={error} what="the audit log" />
        : data.length === 0 ? <EmptyState title="No changes yet" body="Admin changes will appear here." />
        : (
          <Card padded={false}>
            <TableScroller minWidth={980}>
              <TableHead template={TEMPLATE} columns={["When", "Admin", "Action", "What", "Reason"]} />
              {data.map((entry) => (
                <TableRow key={entry.id} template={TEMPLATE}>
                  <span className="text-meta">{new Date(entry.created_at + "Z").toLocaleString()}</span>
                  <span className="text-meta break-all">{entry.actor_email || entry.actor_id}</span>
                  <span className="text-meta font-semibold">{ACTIONS[entry.action] ?? entry.action}</span>
                  <span className="text-meta"><Target entry={entry} /></span>
                  <span className="text-meta break-words">{entry.reason}</span>
                </TableRow>
              ))}
            </TableScroller>
          </Card>
        )}
      <div className="flex gap-2">
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}
          className={PAGE_BUTTON}>Newer</button>
        <button type="button" disabled={data.length < LIMIT} onClick={() => setPage(page + 1)}
          className={PAGE_BUTTON}>Older</button>
      </div>
    </AdminShell>
  );
}
