"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  The admin console chassis (/admin/*): navbar, page column, section tabs and
//  the sign-in / admin gate.
//
//  ⚠️ THE SERVER IS THE GATE, NOT THIS COMPONENT. The token's `role` only
//  decides what to render; the gateway re-checks the admin role against the
//  auth database on every `/admin/*` call. Admins are made on the host with
//  `backend/scripts/grant_admin.py` — there is no sign-up path to admin.
// ─────────────────────────────────────────────────────────────────────────────

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { isAxiosError } from "@eventmind/api";
import { useAuthStore } from "@eventmind/store";
import { Navbar } from "@/components/navbar/Navbar";
import { EmptyState, Tabs } from "@/components/organizer/ConsoleUI";
import { GUTTERS, PAGE_MAX_WIDTH } from "@/lib/layout";
import { roleFromToken } from "@/lib/token-claims";

const SECTIONS = [
  { key: "/admin/events", label: "Events" },
  { key: "/admin/users", label: "Users" },
  { key: "/admin/organizers", label: "Organisers" },
  { key: "/admin/content", label: "Site content" },
  { key: "/admin/audit", label: "Audit log" },
];

export function AdminShell({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const ready = useAuthStore((s) => s._hasHydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const token = useAuthStore((s) => s.tokens?.access_token ?? null);
  const isAdmin = roleFromToken(token) === "admin";

  return (
    <>
      <Navbar />
      <main className={`py-10 ${GUTTERS}`}>
        <div className="mx-auto flex flex-col gap-6" style={{ maxWidth: PAGE_MAX_WIDTH }}>
          <div className="flex flex-col gap-2">
            <p className="text-meta font-semibold" style={{ color: "var(--brand-hint)" }}>Admin console</p>
            <h1 className="text-heading font-extrabold" style={{ color: "var(--brand-text)" }}>{title}</h1>
          </div>
          {!ready ? (
            <p className="text-body">Loading…</p>
          ) : !isAuthenticated ? (
            <p className="text-body"><Link href="/auth" className="underline">Sign in</Link> with an admin account to use the console.</p>
          ) : !isAdmin ? (
            <EmptyState title="Admin access required" body="This account isn't an admin. Ask the site operator to grant admin access, then sign in again." />
          ) : (
            <>
              <Tabs items={SECTIONS} active={pathname ?? ""} onSelect={(key) => router.push(key)} />
              <p className="text-body" style={{ color: "var(--brand-hint)" }}>{intro}</p>
              {children}
            </>
          )}
        </div>
      </main>
    </>
  );
}

/** What to show in place of a list whose load failed. A 401/403 means the
 *  account lost admin access since the page was opened. */
export function LoadError({ error, what }: { error: unknown; what: string }) {
  const denied = isAxiosError(error) && (error.response?.status === 401 || error.response?.status === 403);
  return denied
    ? <EmptyState title="Admin access required" body="Your admin access has changed. Sign out and sign in again." />
    : <EmptyState title={`Couldn't load ${what}`} body="Please try again in a moment." />;
}

/** The server's own explanation of a refused change, when it gave one. */
export function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && typeof detail[0]?.msg === "string") return detail[0].msg.replace(/^Value error, /, "");
    if (error.response?.status === 401 || error.response?.status === 403) return "Your admin access has changed. Sign in again.";
  }
  return "That didn't save. Please try again.";
}

/** The outline paging button (Previous / Next, Newer / Older). */
export const PAGE_BUTTON =
  "rounded-lg px-3.5 py-1.5 text-control font-semibold border-2 border-[var(--brand-control-border)] text-[var(--brand-text)] transition-colors " +
  "disabled:opacity-40 disabled:cursor-not-allowed enabled:hover:bg-[var(--brand-green)] enabled:hover:text-[var(--brand-on-green)] enabled:hover:border-[var(--brand-green)]";

/** Previous / next for an offset-paged admin list. */
export function Pager({ offset, limit, total, onChange }: { offset: number; limit: number; total: number; onChange: (offset: number) => void }) {
  if (total <= limit) return <p className="text-meta" style={{ color: "var(--brand-hint)" }}>{total} total</p>;
  const button = PAGE_BUTTON;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-meta" style={{ color: "var(--brand-hint)" }}>
        {offset + 1}–{Math.min(offset + limit, total)} of {total}
      </p>
      <button type="button" className={button} disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>Previous</button>
      <button type="button" className={button} disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>Next</button>
    </div>
  );
}
