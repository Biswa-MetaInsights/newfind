"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  Admin console → Site content: the CMS. Each card edits one content slot.
//
//  ⚠️ COPY AND LINKS ONLY. Colours, type and layout stay in code under the
//  brand rules; every slot has a fixed shape and length limits, enforced by the
//  server (services/user/app/api/admin_endpoints.py → SLOTS). The maxLength
//  values below only mirror them so an admin sees the limit while typing — if
//  you change one, change both.
//
//  Every save takes a reason and creates a new version; "History" lists the
//  versions and loads any of them back into the form, to save again.
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type ContentKey, type ContentSlot } from "@eventmind/api";
import { AdminShell, LoadError, errorMessage } from "@/components/admin/AdminShell";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { Card, ConsoleButton } from "@/components/organizer/ConsoleUI";
import { inputCls } from "@/components/FormControls";
import { DEFAULT_HERO_CONTENT } from "@/components/HeroCarousel";
import { DEFAULT_FOOTER_TAGLINE } from "@/components/Footer";
import { PAGE_DEFAULTS, SITE_CONTENT_KEY } from "@/lib/site-content";

type Value = Record<string, unknown>;

type Field =
  | { name: string; label: string; kind: "text" | "textarea"; max: number; hint?: string; rows?: number }
  | { name: string; label: string; kind: "toggle"; hint?: string }
  | { name: string; label: string; kind: "select"; options: { value: string; label: string }[] }
  | { name: string; label: string; kind: "lines"; count: number; max: number; hint?: string }
  | { name: string; label: string; kind: "events"; hint?: string };

interface SlotSpec {
  title: string;
  description: string;
  view: string;
  fields: Field[];
  defaults: Value;
}

const SLOTS: Record<ContentKey, SlotSpec> = {
  announcement: {
    title: "Announcement banner",
    description: "A strip above every page. Visitors can close it; changing the message shows it to them again.",
    view: "/",
    defaults: { enabled: false, message: "", link_label: "", link_href: "", tone: "info" },
    fields: [
      { name: "enabled", label: "Show the banner", kind: "toggle" },
      { name: "message", label: "Message", kind: "text", max: 160 },
      { name: "link_label", label: "Link text", kind: "text", max: 30, hint: "Optional. Defaults to “Learn more”." },
      { name: "link_href", label: "Link", kind: "text", max: 300, hint: "Optional. A site path like /explore, or an https:// address." },
      { name: "tone", label: "Style", kind: "select", options: [{ value: "info", label: "Information (green)" }, { value: "warning", label: "Warning (terracotta)" }] },
    ],
  },
  home_hero: {
    title: "Homepage hero",
    description: "The headline and line under it at the top of the homepage. The photos stay as they are.",
    view: "/",
    defaults: { ...DEFAULT_HERO_CONTENT },
    fields: [
      { name: "headline", label: "Headline", kind: "lines", count: 3, max: 26, hint: "Up to three lines of 26 characters, so it fits the hero on every screen." },
      { name: "bold", label: "Bold opening", kind: "text", max: 40 },
      { name: "text", label: "Rest of the line", kind: "text", max: 80 },
      { name: "text_with_count", label: "Rest of the line, with event count", kind: "text", max: 80, hint: "Optional. Used once the number of events is known; put {count} where the number goes." },
    ],
  },
  featured_events: {
    title: "Featured events",
    description: "A row of hand-picked events on the homepage. Events that are deleted, cancelled, unpublished or private drop out on their own.",
    view: "/",
    defaults: { enabled: false, title: "Featured events", event_ids: [] },
    fields: [
      { name: "enabled", label: "Show the row", kind: "toggle" },
      { name: "title", label: "Row title", kind: "text", max: 40 },
      { name: "event_ids", label: "Events", kind: "events", hint: "One event link or ID per line, up to 12, in the order to show them." },
    ],
  },
  footer: {
    title: "Footer",
    description: "The tagline and social links at the bottom of every page.",
    view: "/",
    defaults: { tagline: DEFAULT_FOOTER_TAGLINE, x_url: "", instagram_url: "", linkedin_url: "" },
    fields: [
      { name: "tagline", label: "Tagline", kind: "text", max: 140 },
      { name: "x_url", label: "X (Twitter) link", kind: "text", max: 300 },
      { name: "instagram_url", label: "Instagram link", kind: "text", max: 300 },
      { name: "linkedin_url", label: "LinkedIn link", kind: "text", max: 300 },
    ],
  },
  page_about: {
    title: "About page",
    description: "The page behind the footer's About link.",
    view: "/about",
    defaults: { ...PAGE_DEFAULTS.page_about },
    fields: [
      { name: "title", label: "Title", kind: "text", max: 80 },
      { name: "body", label: "Text", kind: "textarea", max: 20000, rows: 10, hint: "Plain text. Leave a blank line between paragraphs." },
    ],
  },
  page_help: {
    title: "Help page",
    description: "The page behind the footer's Help link.",
    view: "/help",
    defaults: { ...PAGE_DEFAULTS.page_help },
    fields: [
      { name: "title", label: "Title", kind: "text", max: 80 },
      { name: "body", label: "Text", kind: "textarea", max: 20000, rows: 10, hint: "Plain text. Leave a blank line between paragraphs." },
    ],
  },
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export default function AdminContentPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-content"],
    queryFn: () => adminApi.content().then((r) => r.data),
  });
  return (
    <AdminShell title="Site content" intro="Edit the words and links visitors see. Each save needs a reason and creates a new version you can go back to. Colours, fonts and layout are not editable here.">
      {isLoading ? <p className="nf-body">Loading…</p>
        : error ? <LoadError error={error} what="site content" />
        : (
          <div className="flex flex-col gap-6">
            {(data ?? []).map((slot) => <SlotEditor key={`${slot.key}-${slot.version}`} slot={slot} />)}
          </div>
        )}
    </AdminShell>
  );
}

function SlotEditor({ slot }: { slot: ContentSlot }) {
  const spec = SLOTS[slot.key];
  const queryClient = useQueryClient();
  const [value, setValue] = useState<Value>({ ...spec.defaults, ...(slot.value ?? {}) });
  const [confirming, setConfirming] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  // Bumped when a past version is loaded, so fields holding their own typing
  // state (the event list) start over from the loaded value.
  const [loaded, setLoaded] = useState(0);
  const save = useMutation({
    mutationFn: (reason: string) => adminApi.saveContent(slot.key, value, reason),
    onSuccess: () => {
      setConfirming(false);
      queryClient.invalidateQueries({ queryKey: ["admin-content"] });
      queryClient.invalidateQueries({ queryKey: SITE_CONTENT_KEY });
      queryClient.invalidateQueries({ queryKey: ["admin-content-history", slot.key] });
    },
  });
  const history = useQuery({
    queryKey: ["admin-content-history", slot.key],
    queryFn: () => adminApi.contentHistory(slot.key).then((r) => r.data),
    enabled: showHistory,
  });
  const set = (name: string, next: unknown) => setValue((v) => ({ ...v, [name]: next }));

  return (
    <Card>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="nf-card-title" style={{ color: "var(--brand-text)" }}>{spec.title}</h2>
            <p className="nf-meta" style={{ color: "var(--brand-hint)" }}>{spec.description}</p>
            <p className="nf-meta" style={{ color: "var(--brand-hint)" }}>
              {slot.version ? `Version ${slot.version}, saved by ${slot.updated_by}` : "Not edited yet: the site shows its built-in copy."}
              {" · "}<Link href={spec.view} className="underline" target="_blank">View on site</Link>
            </p>
          </div>
          <div className="flex gap-2">
            {slot.version > 0 && (
              <ConsoleButton tone="outline" onClick={() => setShowHistory((s) => !s)}>{showHistory ? "Hide history" : "History"}</ConsoleButton>
            )}
            <ConsoleButton onClick={() => { save.reset(); setConfirming(true); }}>Save</ConsoleButton>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {spec.fields.map((field) => <FieldInput key={`${field.name}-${loaded}`} field={field} value={value[field.name]} onChange={(v) => set(field.name, v)} />)}
        </div>

        {showHistory && (
          <div className="flex flex-col gap-2" style={{ borderTop: "1px solid var(--brand-border)", paddingTop: 16 }}>
            {history.isLoading ? <p className="nf-meta">Loading…</p>
              : history.error ? <p className="nf-meta text-red-500">Couldn&apos;t load the history.</p>
              : (history.data ?? []).map((v) => (
                <div key={v.version} className="flex flex-wrap items-start justify-between gap-3">
                  <p className="nf-meta min-w-0 flex-1" style={{ color: "var(--brand-text)" }}>
                    <strong>Version {v.version}</strong> · {new Date(v.created_at + "Z").toLocaleString()} · {v.updated_by}
                    <br /><span style={{ color: "var(--brand-hint)" }}>{v.reason}</span>
                  </p>
                  <ConsoleButton tone="outline" onClick={() => { setValue({ ...spec.defaults, ...v.value }); setLoaded((n) => n + 1); }}>Load into form</ConsoleButton>
                </div>
              ))}
          </div>
        )}
      </div>
      <ReasonDialog
        key={confirming ? "open" : "closed"}
        open={confirming}
        title={`Save ${spec.title.toLowerCase()}?`}
        summary={<>This goes live on the site straight away, as version {slot.version + 1}.</>}
        confirmLabel="Save and publish"
        pending={save.isPending}
        error={save.isError ? errorMessage(save.error) : undefined}
        onConfirm={(reason) => save.mutate(reason)}
        onClose={() => setConfirming(false)}
      />
    </Card>
  );
}

function FieldInput({ field, value, onChange }: { field: Field; value: unknown; onChange: (value: unknown) => void }) {
  const label = <span className="nf-meta font-semibold" style={{ color: "var(--brand-text)" }}>{field.label}</span>;
  const hint = "hint" in field && field.hint ? <span className="nf-meta" style={{ color: "var(--brand-hint)" }}>{field.hint}</span> : null;

  switch (field.kind) {
    case "toggle":
      return (
        <label className="flex items-center gap-3">
          <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[var(--brand-green)]" />
          {label}
        </label>
      );
    case "select":
      return (
        <label className="flex flex-col gap-2">
          {label}
          <select value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={`${inputCls(false)} max-w-[360px]`}>
            {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      );
    case "lines": {
      const lines = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="flex flex-col gap-2">
          {label}
          {hint}
          {Array.from({ length: field.count }).map((_, i) => (
            <input key={i} type="text" value={lines[i] ?? ""} maxLength={field.max} aria-label={`${field.label} line ${i + 1}`}
              onChange={(e) => {
                const next = Array.from({ length: field.count }, (_, j) => (j === i ? e.target.value : lines[j] ?? ""));
                // Keep trailing blank lines out, but never an empty headline.
                while (next.length > 1 && !next[next.length - 1].trim()) next.pop();
                onChange(next);
              }}
              className={`${inputCls(false)} max-w-[420px]`} />
          ))}
        </div>
      );
    }
    case "events": {
      const ids = Array.isArray(value) ? (value as string[]) : [];
      return (
        <EventIdsInput ids={ids} label={label} hint={hint} onChange={onChange} />
      );
    }
    default: {
      const text = String(value ?? "");
      return (
        <label className="flex flex-col gap-2">
          {label}
          {field.kind === "textarea"
            ? <textarea value={text} maxLength={field.max} rows={field.rows ?? 4} onChange={(e) => onChange(e.target.value)} className={inputCls(false)} />
            : <input type="text" value={text} maxLength={field.max} onChange={(e) => onChange(e.target.value)} className={`${inputCls(false)} max-w-[560px]`} />}
          {hint}
          <span className="nf-meta" style={{ color: "var(--brand-hint)" }}>{text.length}/{field.max}</span>
        </label>
      );
    }
  }
}

/** Free text in, IDs out: a pasted event link and a bare ID both work. The raw
 *  text is kept while typing so a half-pasted line isn't thrown away. */
function EventIdsInput({ ids, label, hint, onChange }: { ids: string[]; label: React.ReactNode; hint: React.ReactNode; onChange: (ids: string[]) => void }) {
  const [text, setText] = useState(ids.join("\n"));
  const parsed = text.split("\n").map((line) => line.match(UUID)?.[0]?.toLowerCase()).filter((id): id is string => !!id);
  return (
    <label className="flex flex-col gap-2">
      {label}
      {hint}
      <textarea value={text} rows={5} onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.split("\n").map((line) => line.match(UUID)?.[0]?.toLowerCase()).filter((id): id is string => !!id));
      }} className={inputCls(false)} />
      <span className="nf-meta" style={{ color: parsed.length > 12 ? "var(--brand-terracotta)" : "var(--brand-hint)" }}>
        {parsed.length} event{parsed.length === 1 ? "" : "s"} recognised{parsed.length > 12 ? " (12 at most)" : ""}
      </span>
    </label>
  );
}
