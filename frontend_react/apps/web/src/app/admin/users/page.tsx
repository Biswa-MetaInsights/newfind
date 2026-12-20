"use client";

// Admin console → Users. Suspending blocks sign-in and signs the account out
// everywhere at once; reactivating lets them sign in again. Nothing is deleted.
// Admin accounts (and your own) can't be changed here — only with
// backend/scripts/grant_admin.py on the host. Server: services/auth/app/api/admin.py.

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminAccount } from "@eventmind/api";
import { useAuthStore } from "@eventmind/store";
import { AdminShell, LoadError, Pager, errorMessage } from "@/components/admin/AdminShell";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { Card, EmptyState, RowAction, TableHead, TableRow, TableScroller, Tabs } from "@/components/organizer/ConsoleUI";
import { inputCls } from "@/components/FormControls";
import { REMOVE_BUTTON } from "@/lib/controls";

type State = "all" | "active" | "suspended";
const STATES = [{ key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "suspended", label: "Suspended" }];
const LIMIT = 25;
const TEMPLATE = "minmax(240px,2fr) 110px 120px 130px 130px";

export default function AdminUsersPage() {
  return (
    <AdminShell title="Users" intro="Every NewFind account. Suspending one blocks sign-in and signs it out on every device; you can reactivate it at any time.">
      <UserList />
    </AdminShell>
  );
}

function UserList() {
  const me = useAuthStore((s) => s.userEmail);
  const [q, setQ] = useState("");
  const [state, setState] = useState<State>("all");
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<AdminAccount | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-users", q, state, offset],
    queryFn: () => adminApi.users({ q: q || undefined, state, limit: LIMIT, offset }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
  const suspending = !!target?.is_active;
  const change = useMutation({
    mutationFn: (reason: string) => adminApi.setUserStatus(target!.id, suspending ? "suspend" : "reactivate", reason),
    onSuccess: () => { setTarget(null); queryClient.invalidateQueries({ queryKey: ["admin-users"] }); },
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }}
          placeholder="Search by email" aria-label="Search users by email" className={`${inputCls(false)} max-w-[360px]`} />
        <Tabs items={STATES} active={state} onSelect={(key) => { setState(key as State); setOffset(0); }} />
      </div>
      {isLoading ? <p className="nf-body">Loading…</p>
        : error ? <LoadError error={error} what="users" />
        : !data?.items.length ? <EmptyState title="No users" body="Nothing matches this search." />
        : (
          <Card padded={false}>
            <TableScroller minWidth={760}>
              <TableHead template={TEMPLATE} columns={["Email", "Role", "Status", "Joined", ""]} />
              {data.items.map((user) => {
                const locked = user.role === "admin" || user.email === me;
                return (
                  <TableRow key={user.id} template={TEMPLATE}>
                    <span className="nf-body break-all" style={{ color: "var(--brand-text)" }}>{user.email}</span>
                    <span className="nf-meta">{user.role}</span>
                    <span className="nf-meta" style={{ color: user.is_active ? undefined : "var(--brand-terracotta)" }}>
                      {user.is_active ? "Active" : "Suspended"}
                    </span>
                    <span className="nf-meta">{user.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}</span>
                    <div className="flex justify-end">
                      {locked ? (
                        <RowAction disabled title="Admin accounts are managed on the server">—</RowAction>
                      ) : user.is_active ? (
                        <button type="button" onClick={() => { change.reset(); setTarget(user); }}
                          className={`${REMOVE_BUTTON} rounded-lg px-3.5 py-1.5 text-[17px] font-semibold whitespace-nowrap`}>
                          Suspend
                        </button>
                      ) : (
                        <RowAction onClick={() => { change.reset(); setTarget(user); }}>Reactivate</RowAction>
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
        key={target?.id ?? "closed"}
        open={!!target}
        title={suspending ? "Suspend this account?" : "Reactivate this account?"}
        summary={target && (suspending
          ? <><strong>{target.email}</strong> will be signed out on every device and won&apos;t be able to sign in until you reactivate the account. Their events and tickets are not touched.</>
          : <><strong>{target.email}</strong> will be able to sign in again.</>)}
        confirmLabel={suspending ? "Suspend account" : "Reactivate account"}
        destructive={suspending}
        pending={change.isPending}
        error={change.isError ? errorMessage(change.error) : undefined}
        onConfirm={(reason) => change.mutate(reason)}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
