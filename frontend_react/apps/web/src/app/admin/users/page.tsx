"use client";

// Admin console → Users. Two ways to take an account off NewFind, both
// reversible: Suspend (temporary: sign-in blocked, signed out everywhere) and
// Delete, which ARCHIVES — the account is kept and marked deleted, can't sign
// in, and every event it organises is archived too, with ticket holders of the
// upcoming ones emailed. Restore brings a deleted account back; its events stay
// archived. Admin accounts (and your own) can't be changed here — only with
// backend/scripts/grant_admin.py on the host. Server: services/auth/app/api/admin.py.

import { useState, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminAccount } from "@eventmind/api";
import { useAuthStore } from "@eventmind/store";
import { AdminShell, LoadError, Pager, errorMessage } from "@/components/admin/AdminShell";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { Card, EmptyState, RowAction, TableHead, TableRow, TableScroller, Tabs } from "@/components/organizer/ConsoleUI";
import { inputCls } from "@/components/FormControls";
import { REMOVE_BUTTON } from "@/lib/controls";

type State = "all" | "active" | "suspended" | "deleted";
type Action = "suspend" | "reactivate" | "delete" | "restore";
const STATES = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "suspended", label: "Suspended" },
  { key: "deleted", label: "Deleted" },
];
const LIMIT = 25;
const TEMPLATE = "minmax(240px,2fr) 110px 120px 130px 220px";
const STATE_LABEL: Record<AdminAccount["state"], string> = { active: "Active", suspended: "Suspended", deleted: "Deleted" };

const DIALOG: Record<Action, { title: string; confirm: string; destructive: boolean; summary: (email: ReactNode) => ReactNode }> = {
  suspend: {
    title: "Suspend this account?", confirm: "Suspend account", destructive: true,
    summary: (email) => <>{email} will be signed out on every device and won&apos;t be able to sign in until you reactivate the account. Their events and tickets are not touched.</>,
  },
  reactivate: {
    title: "Reactivate this account?", confirm: "Reactivate account", destructive: false,
    summary: (email) => <>{email} will be able to sign in again.</>,
  },
  delete: {
    title: "Delete this account?", confirm: "Delete account", destructive: true,
    summary: (email) => <>{email} will be archived: signed out everywhere, unable to sign in, and hidden from the site. <strong>Every event they organise is archived too</strong>, and ticket holders of upcoming ones get an email that the event is cancelled. Nothing is erased; you can restore the account from the Deleted list.</>,
  },
  restore: {
    title: "Restore this account?", confirm: "Restore account", destructive: false,
    summary: (email) => <>{email} will be able to sign in again. Their archived events stay archived; restore any you need from Events.</>,
  },
};

export default function AdminUsersPage() {
  return (
    <AdminShell title="Users" intro="Every NewFind account. Suspend blocks sign-in for now; Delete archives the account and its events. Both can be undone.">
      <UserList />
    </AdminShell>
  );
}

function UserList() {
  const me = useAuthStore((s) => s.userEmail);
  const [q, setQ] = useState("");
  const [state, setState] = useState<State>("all");
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<{ user: AdminAccount; action: Action } | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-users", q, state, offset],
    queryFn: () => adminApi.users({ q: q || undefined, state, limit: LIMIT, offset }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
  const change = useMutation({
    mutationFn: (reason: string) => adminApi.setUserStatus(target!.user.id, target!.action, reason),
    onSuccess: () => {
      setTarget(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
    },
  });
  const open = (user: AdminAccount, action: Action) => { change.reset(); setTarget({ user, action }); };
  const danger = `${REMOVE_BUTTON} rounded-lg px-3.5 py-1.5 text-[17px] font-semibold whitespace-nowrap`;
  const dialog = target ? DIALOG[target.action] : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }}
          placeholder="Search by email" aria-label="Search users by email" className={`${inputCls(false)} max-w-[360px]`} />
        <Tabs items={STATES} active={state} onSelect={(key) => { setState(key as State); setOffset(0); }} />
      </div>
      {isLoading ? <p className="text-body">Loading…</p>
        : error ? <LoadError error={error} what="users" />
        : !data?.items.length ? <EmptyState title="No users" body="Nothing matches this search." />
        : (
          <Card padded={false}>
            <TableScroller minWidth={860}>
              <TableHead template={TEMPLATE} columns={["Email", "Role", "Status", "Joined", ""]} />
              {data.items.map((user) => {
                const locked = user.role === "admin" || user.email === me;
                return (
                  <TableRow key={user.id} template={TEMPLATE}>
                    <span className="text-body break-all" style={{ color: "var(--brand-text)" }}>{user.email}</span>
                    <span className="text-meta">{user.role}</span>
                    <span className="text-meta" style={{ color: user.state === "active" ? undefined : "var(--brand-terracotta)" }}>
                      {STATE_LABEL[user.state]}
                    </span>
                    <span className="text-meta">{user.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}</span>
                    <div className="flex justify-end gap-2">
                      {locked ? (
                        <RowAction disabled title="Admin accounts are managed on the server">—</RowAction>
                      ) : user.state === "deleted" ? (
                        <RowAction onClick={() => open(user, "restore")}>Restore</RowAction>
                      ) : (
                        <>
                          {user.state === "active"
                            ? <RowAction onClick={() => open(user, "suspend")}>Suspend</RowAction>
                            : <RowAction onClick={() => open(user, "reactivate")}>Reactivate</RowAction>}
                          <button type="button" onClick={() => open(user, "delete")} className={danger}>Delete</button>
                        </>
                      )}
                    </div>
                  </TableRow>
                );
              })}
            </TableScroller>
          </Card>
        )}
      {data && <Pager offset={offset} limit={LIMIT} total={data.total} onChange={setOffset} />}
      <ReasonDialog
        key={target ? target.user.id + target.action : "closed"}
        open={!!target}
        title={dialog?.title ?? ""}
        summary={target && dialog?.summary(<strong>{target.user.email}</strong>)}
        confirmLabel={dialog?.confirm ?? ""}
        destructive={dialog?.destructive}
        pending={change.isPending}
        error={change.isError ? errorMessage(change.error) : undefined}
        onConfirm={(reason) => change.mutate(reason)}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
