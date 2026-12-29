'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { useAuthStore } from '@eventmind/store';
import { collaboration } from '@/lib/operations';

/** One entry point for both the event page and organiser attendee list. */
export function PrivateChatButton({eventId, attendeeId, organizer = false}: {
  eventId: string; attendeeId?: string; organizer?: boolean;
}) {
  const router = useRouter();
  const tr = useT();
  const ready = useAuthStore(s => s._hasHydrated);
  const signedIn = useAuthStore(s => s.isAuthenticated);
  const start = useMutation({
    mutationFn: () => collaboration.start(eventId, attendeeId),
    onSuccess: response => router.push(`/chat/${response.data.id}`),
  });
  if (!ready) return null;
  if (!signedIn) return <Link href={`/auth?next=${encodeURIComponent(`/event/${eventId}`)}`} className="block underline py-3">{tr("Sign in to message the organiser")}</Link>;
  if (organizer && !attendeeId) return <Link href={`/organizer/attendees?event=${eventId}`} className="block underline py-3">{tr("Message an attendee")}</Link>;
  return <div className="my-3">
    <button type="button" disabled={start.isPending} onClick={() => start.mutate()}
      className="min-h-11 px-4 py-2 rounded-lg border-2 border-[var(--brand-control-border)] text-[var(--brand-text)] hover:bg-[var(--brand-green)] hover:text-[var(--brand-on-green)] disabled:opacity-60">
      {tr(start.isPending ? 'Opening conversation…' : attendeeId ? 'Message privately' : 'Message organiser privately')}
    </button>
    {start.isError && <p role="alert" className="nf-meta mt-2">{tr("Conversation unavailable. You need a ticket for this event. Please retry if you already have one.")}</p>}
  </div>;
}
