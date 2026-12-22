"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  Admin console → Organisers (/admin/organizers) — the only way an organiser
//  becomes able to publish (issue #36). Approve and Revoke both take a written
//  reason, kept in the audit log. The admin gate is AdminShell's; the real one
//  is the gateway's server-side role check.
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminOrganizerApi } from "@eventmind/api";
import type { OrganizerProfile } from "@eventmind/types";
import { AdminShell, LoadError, errorMessage } from "@/components/admin/AdminShell";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { Card, ConsoleButton, EmptyState, Tabs } from "@/components/organizer/ConsoleUI";

type Queue = "pending" | "verified" | "unverified";
type Decision = "verified" | "unverified";

const QUEUES: { key: Queue; label: string }[] = [
  { key: "pending", label: "Awaiting review" },
  { key: "verified", label: "Approved" },
  { key: "unverified", label: "Revoked" },
];

export default function AdminOrganizersPage() {
  return (
    <AdminShell title="Organisers" intro="Only approved organisers can publish events. Check each applicant's company and payout details before approving.">
      <ReviewQueues />
    </AdminShell>
  );
}

function ReviewQueues() {
  const [queue, setQueue] = useState<Queue>("pending");
  const [pending, setPending] = useState<{ profile: OrganizerProfile; decision: Decision } | null>(null);
  const queryClient = useQueryClient();
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["admin-organizers", queue],
    queryFn: () => adminOrganizerApi.list(queue).then((r) => r.data),
  });
  const decide = useMutation({
    mutationFn: (reason: string) => adminOrganizerApi.decide(pending!.profile.user_id, pending!.decision, reason),
    onSuccess: () => { setPending(null); queryClient.invalidateQueries({ queryKey: ["admin-organizers"] }); },
  });
  const open = (profile: OrganizerProfile, decision: Decision) => { decide.reset(); setPending({ profile, decision }); };
  const approving = pending?.decision === "verified";

  return (
    <>
      <Tabs items={QUEUES} active={queue} onSelect={(key) => setQueue(key as Queue)} />
      {isLoading ? (
        <p className="text-body">Loading…</p>
      ) : error ? (
        <LoadError error={error} what="applications" />
      ) : data.length === 0 ? (
        <EmptyState title="Nothing here" body={queue === "pending" ? "No organiser applications are waiting for review." : "No organisers in this list."} />
      ) : (
        <div className="flex flex-col gap-4">
          {data.map((profile) => <Applicant key={profile.user_id} profile={profile} onDecide={open} />)}
        </div>
      )}
      <ReasonDialog
        key={pending ? pending.profile.user_id + pending.decision : "closed"}
        open={!!pending}
        title={approving ? "Approve this organiser?" : "Revoke this organiser?"}
        summary={pending && (approving
          ? <><strong>{pending.profile.company_name}</strong> will be able to publish public events straight away.</>
          : <><strong>{pending.profile.company_name}</strong> won&apos;t be able to publish new events. Events already live stay live; remove them from Events if needed.</>)}
        confirmLabel={approving ? "Approve" : "Revoke"}
        destructive={!approving}
        pending={decide.isPending}
        error={decide.isError ? errorMessage(decide.error) : undefined}
        onConfirm={(reason) => decide.mutate(reason)}
        onClose={() => setPending(null)}
      />
    </>
  );
}

function Applicant({ profile, onDecide }: { profile: OrganizerProfile; onDecide: (profile: OrganizerProfile, decision: Decision) => void }) {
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
          <p className="text-title font-semibold" style={{ color: "var(--brand-text)" }}>{profile.company_name}</p>
          <div className="flex gap-2">
            {profile.verification_status !== "verified" && (
              <ConsoleButton onClick={() => onDecide(profile, "verified")}>Approve</ConsoleButton>
            )}
            {profile.verification_status !== "unverified" && (
              <ConsoleButton tone="outline" onClick={() => onDecide(profile, "unverified")}>Revoke</ConsoleButton>
            )}
          </div>
        </div>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 text-meta">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt style={{ color: "var(--brand-hint)" }}>{label}</dt>
              <dd className="break-words" style={{ color: "var(--brand-text)" }}>{value?.trim() || "—"}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}
