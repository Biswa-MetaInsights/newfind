"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  The confirmation every admin change goes through: what is about to happen,
//  and a written reason. The reason is stored in the audit log with the admin's
//  email, so it must stand on its own for whoever reads it later.
//
//  The server enforces the 10-character minimum too (backend/shared/admin.py);
//  this only spares the round trip.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, type ReactNode } from "react";
import { ModalShell } from "@/components/ModalShell";
import { ConsoleButton } from "@/components/organizer/ConsoleUI";
import { inputCls } from "@/components/FormControls";

export const REASON_MIN = 10;

export function ReasonDialog({
  open, title, summary, confirmLabel, destructive = false, pending = false, error, onConfirm, onClose,
}: {
  open: boolean;
  title: string;
  summary: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  pending?: boolean;
  /** The server's refusal, shown under the field. */
  error?: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const clean = reason.trim().replace(/\s+/g, " ");
  const short = clean.length < REASON_MIN;
  const close = () => { setReason(""); onClose(); };

  return (
    <ModalShell open={open} title={title} onClose={close} width="max-w-lg"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <ConsoleButton tone="outline" onClick={close}>Cancel</ConsoleButton>
          <ConsoleButton tone={destructive ? "accent" : "green"} disabled={short || pending}
            title={short ? `Write a reason of at least ${REASON_MIN} characters` : undefined}
            onClick={() => onConfirm(clean)}>
            {pending ? "Saving…" : confirmLabel}
          </ConsoleButton>
        </div>
      }>
      <div className="flex flex-col gap-4">
        <div className="text-body" style={{ color: "var(--brand-text)" }}>{summary}</div>
        <label className="flex flex-col gap-2">
          <span className="text-meta font-semibold" style={{ color: "var(--brand-text)" }}>
            Reason <span style={{ color: "var(--brand-hint)" }}>(required, kept in the audit log)</span>
          </span>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4} maxLength={1000}
            placeholder="For example: Reported by three attendees as a fake listing; organiser didn't reply within 48 hours."
            className={inputCls(false)} autoFocus />
          <span className="text-meta" style={{ color: "var(--brand-hint)" }}>
            {short ? `${clean.length}/${REASON_MIN} characters minimum` : `${clean.length}/1000`}
          </span>
        </label>
        {error && <p role="alert" className="text-meta text-red-500">{error}</p>}
      </div>
    </ModalShell>
  );
}
