"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  "Publish event" — the confirmation a draft passes through on its way to being
//  findable by strangers.
//
//  ⚠️ IT SETS `status: "published"` AND NOTHING ELSE — the mirror of
//  `CancelEventModal`. No announcement goes out, no room is opened, nobody is
//  told (TODO.md §19.1, §20). The dialog says so rather than letting an
//  organiser assume a launch happened.
//
//  ⚠️ THE CAPACITY WARNING IS NOT PEDANTRY. `/event/[id]` computes
//  `left = capacity - tickets_sold` and renders "Sold Out" with a disabled CTA
//  at zero — so publishing an event whose capacity is still 0 produces a live
//  listing nobody can book, which looks like a bug in the product rather than a
//  blank field. It warns and still allows it: an organiser may be publishing to
//  hold the URL. **Do not turn it into a hard block without asking.**
// ─────────────────────────────────────────────────────────────────────────────

import { useT } from "@/lib/i18n";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "@eventmind/api";
import type { Event } from "@eventmind/types";
import { eventsSource } from "@/lib/data-source";
import { formatPrice } from "@/lib/currency";
import { ModalShell } from "@/components/ModalShell";

export function PublishEventModal({
  event,
  open,
  onClose,
}: {
  event: Event;
  open: boolean;
  onClose: () => void;
}) {
  const tr = useT();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const noCapacity = (event.capacity ?? 0) <= 0;

  const publish = useMutation({
    mutationFn: () =>
      eventsSource.update(String(event.id), { status: "published" }).then((r) => r.data),
    onSuccess: (updated) => {
      queryClient.setQueryData(["event", String(event.id)], updated);
      queryClient.invalidateQueries({ queryKey: ["organizer-events"] });
      onClose();
    },
    // A 403 here is the publish gate: only a verified organiser can publish.
    // The API's message says so and what to do instead, so show it as-is.
    onError: (cause) => {
      const detail = isAxiosError(cause) && cause.response?.status === 403 ? cause.response.data?.detail : undefined;
      setError(typeof detail === "string" ? detail : tr("Could not publish the event. Please try again."));
    },
  });

  return (
    <ModalShell
      open={open}
      title={tr("Publish this event?")}
      onClose={onClose}
      footer={
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="nf-btn-sm flex-1 py-3 rounded-lg text-small font-bold transition-colors"
            style={{ border: "2px solid var(--brand-control-border)", color: "var(--brand-text)" }}
          >
            {tr("Not yet")}
          </button>
          <button
            type="button"
            onClick={() => { setError(null); publish.mutate(); }}
            disabled={publish.isPending}
            className="nf-btn flex-[2] py-3 rounded-lg text-small font-bold text-[var(--brand-on-green)] transition-colors disabled:opacity-60"
            style={{ backgroundColor: "var(--brand-green)" }}
          >
            {publish.isPending ? tr("Publishing…") : tr("Yes, publish it")}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-small leading-relaxed text-[var(--brand-text)]">
          <b>{event.title}</b> {tr("appears in search and on the home page, and anyone can book it at")}{" "}
          <b>{tr(formatPrice(event.price, event.currency))}</b>.
        </p>

        {noCapacity && (
          <div className="rounded-lg px-4 py-3" style={{ border: "1px solid var(--brand-border)" }}>
            <p className="text-meta leading-relaxed text-[var(--brand-text)]">
              <b>{tr("The allowed number of participants is 0.")}</b> {tr("The page will show")} <i>{tr("Sold Out")}</i> {tr("and nobody can book. Set a capacity in")} <i>{tr("Edit details")}</i> {tr("first.")}
            </p>
          </div>
        )}

        {/* Stated plainly BECAUSE it is not built. See the file header. */}
        <div
          className="rounded-lg px-4 py-3 space-y-2"
          style={{ border: "1px solid var(--brand-border)" }}
        >
          <p className="text-meta font-bold text-[var(--brand-text)]">{tr("What this does not do")}</p>
          <ul className="text-meta leading-relaxed list-disc pl-5 text-[var(--brand-text)]">
            <li>{tr("Nobody is notified — there is no announcement on publish.")}</li>
            <li>{tr("You can still edit or cancel afterwards.")}</li>
          </ul>
        </div>

        {error && (
          <p className="text-meta px-4 py-3 rounded-lg bg-red-50 text-red-600 border border-red-200">{tr(error)}</p>
        )}
      </div>
    </ModalShell>
  );
}
