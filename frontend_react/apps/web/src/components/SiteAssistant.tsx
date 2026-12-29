"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { inputCls } from "@/components/FormControls";
import { fallbackGuide, type GuideLink, type GuideReply } from "@/lib/site-guide";

type Message = {id: string; role: "user" | "assistant"; text: string; links?: GuideLink[]};

export function SiteAssistant() {
  const tr = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const raised = path.startsWith("/event/") || path === "/organizer/create";

  const hidden = /^\/(?:auth|organizer|checkout|chat|dashboard|admin|forgot-password|reset-password|verify-email)(?:\/|$)/.test(path);
  useEffect(() => { if (hidden) setOpen(false); }, [hidden]);
  function close() { setOpen(false); launcher.current?.focus(); }
  function newChat() {
    activeRequest.current?.abort();
    activeRequest.current = null;
    inFlight.current = false;
    setMessages([]);
    setText("");
    setBusy(false);
    input.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); launcher.current?.focus(); } };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [messages, busy]);

  async function send(question = text) {
    const message = question.trim();
    if (!message || inFlight.current) return;
    inFlight.current = true;
    const controller = new AbortController();
    activeRequest.current = controller;
    const previous = messages.filter(item => item.role === "user").slice(-2).map(item => item.text);
    setMessages(items => [...items.slice(-19), {id: crypto.randomUUID(), role: "user", text: message}]);
    setText(""); setBusy(true);
    let reply: GuideReply;
    try {
      const response = await fetch("/api/site-assistant", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({message, history: previous, currentPath: path}), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(16000)]),
      });
      if (!response.ok) throw new Error("unavailable");
      reply = await response.json();
      if (typeof reply.reply !== "string" || !Array.isArray(reply.links)) throw new Error("invalid");
    } catch { reply = fallbackGuide(message, path); }
    // A reset may have started a fresh conversation while this request settled.
    if (activeRequest.current !== controller) return;
    activeRequest.current = null;
    setMessages(items => [...items, {id: crypto.randomUUID(), role: "assistant", text: reply.reply, links: reply.links}]);
    setBusy(false); inFlight.current = false; input.current?.focus();
  }

  if (hidden) return null;
  return <aside className={`nf-chat-widget fixed right-4 sm:right-6 z-50 flex flex-col items-end gap-3 ${raised ? "bottom-[calc(112px_+_env(safe-area-inset-bottom))]" : "bottom-[calc(24px_+_env(safe-area-inset-bottom))]"}`} aria-label={tr("NewFind AI assistant")}>
    {open && <section id="newfind-assistant" role="dialog" aria-modal="false" aria-labelledby="newfind-assistant-title"
      className="w-[min(380px,calc(100vw_-_32px))] max-h-[min(580px,calc(100dvh_-_160px))] flex flex-col rounded-lg border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-text)] shadow-2xl overflow-hidden max-sm:fixed max-sm:inset-x-2 max-sm:bottom-[calc(8px_+_env(safe-area-inset-bottom))] max-sm:w-auto max-sm:max-h-[80dvh]">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 bg-[var(--brand-green)] text-[var(--brand-on-green)] px-4 py-3 shrink-0">
        <h2 id="newfind-assistant-title" className="text-control font-bold min-w-0 flex-1">{tr("NewFind AI assistant")}</h2>
        <button type="button" className="nf-hit min-h-11 min-w-11 rounded-lg font-bold hover:opacity-80" onClick={close} aria-label={tr("Close assistant")}>×</button>
        {(messages.length > 0 || text.length > 0) && <button type="button" className="col-span-2 justify-self-start min-h-11 rounded-lg px-2 text-control font-bold hover:opacity-80" onClick={newChat}>{tr("New chat")}</button>}
      </header>
      <div ref={log} role="log" aria-label={tr("Assistant conversation")} aria-live="polite" aria-relevant="additions" className="p-4 space-y-4 overflow-y-auto min-h-0 text-small">
        <p>{tr("Ask me about NewFind, finding events, tickets or organising. I'll point you to the right page.")}</p>
        {messages.length === 0 && <div className="flex flex-wrap gap-2">{["Where are my tickets?", "How do I create an event?", "How do I message an organiser?"].map(question => <button key={question} type="button" className="min-h-11 rounded-lg border-2 border-[var(--brand-control-border)] px-3 py-2 text-left hover:bg-[var(--brand-green)] hover:text-[var(--brand-on-green)]" onClick={() => void send(question)}>{tr(question)}</button>)}</div>}
        {messages.map(item => <article key={item.id} className={`rounded-lg p-3 break-words ${item.role === "user" ? "bg-[color-mix(in_srgb,var(--brand-green)_10%,transparent)]" : "border border-[var(--brand-border)]"}`}>
          <p className="font-bold mb-1">{tr(item.role === "user" ? "You" : "NewFind AI assistant")}</p>
          <p className="whitespace-pre-wrap">{item.role === "user" ? item.text : tr(item.text)}</p>
          {!!item.links?.length && <ul className="mt-2 space-y-1">{item.links.map(item => <li key={item.href}><Link className="inline-flex min-h-11 items-center underline font-semibold" href={item.href} onClick={close}>{tr(item.label)}</Link></li>)}</ul>}
        </article>)}
        {busy && <p role="status">{tr("Finding the right page…")}</p>}
      </div>
      <form className="border-t border-[var(--brand-border)] p-3 shrink-0 space-y-2" onSubmit={event => {event.preventDefault(); void send();}}>
        <label htmlFor="newfind-assistant-question" className="sr-only">{tr("Your question about NewFind")}</label>
        <div className="flex gap-2"><input ref={input} id="newfind-assistant-question" className={`${inputCls(false)} min-w-0 flex-1 text-control`} value={text} onChange={event => setText(event.target.value)} maxLength={1000} placeholder={tr("Ask about NewFind…")} autoComplete="off" />
          <button type="submit" disabled={busy || !text.trim()} className="rounded-lg px-4 min-h-11 bg-[var(--brand-green)] text-[var(--brand-on-green)] text-control font-bold enabled:hover:bg-[var(--brand-green-hover)] disabled:opacity-50">{tr("Send")}</button></div>
        <p className="text-meta">{tr("AI website guide. Never share passwords or payment details.")}</p>
      </form>
    </section>}
    <button ref={launcher} type="button" aria-controls="newfind-assistant" aria-expanded={open} aria-haspopup="dialog" onClick={() => open ? close() : setOpen(true)}
      className={`min-h-12 flex items-center gap-2 px-4 py-3 rounded-lg bg-[var(--brand-terracotta)] text-[var(--brand-on-terracotta)] shadow-lg text-control font-bold hover:bg-[var(--brand-terracotta-hover)] ${open ? "max-sm:hidden" : ""}`}>
      <svg className="w-5 h-5 shrink-0" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z"/></svg>
      {tr("Ask NewFind")}
    </button>
  </aside>;
}
