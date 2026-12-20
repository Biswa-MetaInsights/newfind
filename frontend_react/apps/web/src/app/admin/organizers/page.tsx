// ─────────────────────────────────────────────────────────────────────────────
//  Organiser approval (/admin/organizers) — the only way an organiser becomes
//  able to publish (issue #36). Admin-only.
//
//  ⚠️ THE SERVER IS THE GATE, NOT THIS PAGE. The `role` read from the token
//  below only decides what to render; the gateway re-checks the admin role
//  against the auth database on every call. Admins are made on the host with
//  `backend/scripts/grant_admin.py` — there is no sign-up path to admin.
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminOrganizerApi, isAxiosError } from "@eventmind/api";
import { useAuthStore } from "@eventmind/store";
import type { OrganizerProfile } from "@eventmind/types";
import { Navbar } from "@/components/navbar/Navbar";
import { Card, ConsoleButton, EmptyState, Tabs } from "@/components/organizer/ConsoleUI";
import { GUTTERS, PAGE_MAX_WIDTH } from "@/lib/layout";
import { roleFromToken } from "@/lib/token-claims";

type Queue = "pending" | "verified" | "unverified";

const QUEUES: { key: Queue; label: string }[] = [
  { key: "pending", label: "Awaiting review" },
  { key: "verified", label: "Approved" },
  { key: "unverified", label: "Revoked" },
];

export default function AdminOrganizersPage() {
  const ready = useAuthStore((s) => s._hasHydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const token = useAuthStore((s) => s.tokens?.access_token ?? null);
  const isAdmin = roleFromToken(token) === "admin";

  return (
    <>
      <Navbar />
      <main className={`py-10 ${GUTTERS}`}>
        <div className="mx-auto flex flex-col gap-6" style={{ maxWidth: PAGE_MAX_WIDTH }}>
          <h1 className="nf-section-title" style={{ color: "var(--brand-text)" }}>Organiser approval</h1>
          {!ready ? (
            <p className="nf-body">Loading…</p>
          ) : !isAuthenticated ? (
            <p className="nf-body"><Link href="/auth">Sign in</Link> with an admin account to review organisers.</p>
          ) : !isAdmin ? (
            <EmptyState title="Admin access required" body="This account can't review organisers. Ask the site operator to grant admin access, then sign in again." />
          ) : (
            <ReviewQueues />
          )}
        </div>
      </main>
    </>
  );
}

function ReviewQueues() {
  const [queue, setQueue] = useState<Queue>("pending");
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["admin-organizers", queue],
    queryFn: () => adminOrganizerApi.list(queue).then((r) => r.data),
  });
  const denied = isAxiosError(error) && (error.response?.status === 401 || error.response?.status === 403);

  return (
    <>
      <p className="nf-body" style={{ color: "var(--brand-hint)" }}>
        Only approved organisers can publish events. Check each applicant&apos;s company and payout details before approving.
      </p>
      <Tabs items={QUEUES} active={queue} onSelect={(key) => setQueue(key as Queue)} />
      {isLoading ? (
        <p className="nf-body">Loading…</p>
      ) : denied ? (
        <EmptyState title="Admin access required" body="Your admin access has changed. Sign out and sign in again." />
      ) : error ? (
        <EmptyState title="Couldn't load applications" body="Please try again in a moment." />
      ) : data.length === 0 ? (
        <EmptyState title="Nothing here" body={queue === "pending" ? "No organiser applications are waiting for review." : "No organisers in this list."} />
      ) : (
        <div className="flex flex-col gap-4">
          {data.map((profile) => <Applicant key={profile.user_id} profile={profile} />)}
        </div>
      )}
    </>
  );
}

function Applicant({ profile }: { profile: OrganizerProfile }) {
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const decide = useMutation({
    mutationFn: (status: "verified" | "unverified") => adminOrganizerApi.decide(profile.user_id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-organizers"] }),
    onError: () => setFailed(true),
  });
  const details: [string, string | undefined][] = [
    ["Applicant", profile.full_name],
    ["Company address", profile.company_address],
    ["Company email", profile.company_email],
    ["Contact email", profile.contact_email],
    ["Website", profile.company_website],
    ["Country", profile.country],
    ["Registration number", profile.registration_number],
    ["Bank", profile.bank_name],
    ["Account number", profile.bank_account_number],
  ];

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="nf-card-title" style={{ color: "var(--brand-text)" }}>{profile.company_name}</p>
          <div className="flex gap-2">
            {profile.verification_status !== "verified" && (
              <ConsoleButton disabled={decide.isPending} onClick={() => { setFailed(false); decide.mutate("verified"); }}>Approve</ConsoleButton>
            )}
            {profile.verification_status !== "unverified" && (
              <ConsoleButton tone="outline" disabled={decide.isPending} onClick={() => { setFailed(false); decide.mutate("unverified"); }}>Revoke</ConsoleButton>
            )}
          </div>
        </div>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 nf-meta">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt style={{ color: "var(--brand-hint)" }}>{label}</dt>
              <dd className="break-words" style={{ color: "var(--brand-text)" }}>{value?.trim() || "—"}</dd>
            </div>
          ))}
        </dl>
        {failed && <p role="alert" className="nf-meta text-red-500">That didn&apos;t save. Please try again.</p>}
      </div>
    </Card>
  );
}
