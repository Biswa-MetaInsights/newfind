"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient, isAxiosError } from "@eventmind/api";

import { rememberOrganiserSignIn, rememberReturnPath } from "@/lib/organiser-signin";

type Provider = "google" | "facebook";
type Capabilities = Record<Provider, boolean>;
const providers = [
  { id: "google", name: "Google", color: "#DB4437", initial: "G", host: "accounts.google.com" },
  { id: "facebook", name: "Facebook", color: "#1877F2", initial: "f", host: "www.facebook.com" },
] as const;

export function SocialSignIn({ mode = "signin", disabled = false, organiser = false }: { mode?: "signin" | "link"; disabled?: boolean; organiser?: boolean }) {
  const tr = useT();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  const capabilities = useQuery({
    queryKey: ["auth-capabilities"],
    queryFn: () => apiClient.get<Capabilities>("/auth/capabilities").then(r => r.data),
    staleTime: 60_000,
    retry: false,
  });
  const connected = useQuery({
    queryKey: ["connected-social-accounts"],
    queryFn: () => apiClient.get<{ providers: Provider[] }>("/auth/oauth/accounts").then(r => r.data.providers),
    enabled: mode === "link",
    retry: false,
  });

  async function start(provider: typeof providers[number]) {
    setError("");
    setBusy(provider.id);
    try {
      const { data } = await apiClient.post<{ authorization_url: string }>(`/auth/oauth/${provider.id}/start`, { intent: mode }, { withCredentials: true });
      const target = new URL(data.authorization_url);
      if (target.protocol !== "https:" || target.hostname !== provider.host) throw new Error("Invalid provider destination");
      if (mode === "signin" && organiser) {
        rememberOrganiserSignIn(target.searchParams.get("state") ?? "", window.sessionStorage);
      }
      if (mode === "signin" && !organiser) {
        try { rememberReturnPath(target.searchParams.get("state") ?? "", new URLSearchParams(window.location.search).get("next"), window.sessionStorage); }
        catch { /* sign-in remains available without optional return intent */ }
      }
      window.location.assign(target.href);
    } catch (cause) {
      const detail = isAxiosError(cause) ? cause.response?.data?.detail : undefined;
      setError(detail === "Start social sign-in from NewFind"
        ? tr("{name} sign-in is temporarily unavailable on this website. Please sign in with email and password while we resolve it.", { name: provider.name })
        : typeof detail === "string" ? detail : tr("{name} sign-in could not start. Please try again or use email and password.", { name: provider.name }));
      setBusy(null);
    }
  }

  // Sign-in shows only the providers that are switched on, and nothing at all
  // (not even the OR divider) while none is: a button that can never work is
  // noise (issue #46). The settings page keeps every provider, greyed out.
  const shown = mode === "signin"
    ? providers.filter(provider => capabilities.data?.[provider.id] === true)
    : providers;
  if (mode === "signin" && shown.length === 0) return null;

  return <div className="space-y-4">
    {mode === "signin" && <div className="my-5 lg:my-8 flex items-center gap-4">
      <div className="flex-1 h-px bg-[var(--brand-border)]" />
      <span className="text-[var(--brand-hint)] font-semibold text-meta">{tr("OR")}</span>
      <div className="flex-1 h-px bg-[var(--brand-border)]" />
    </div>}
    {error && <div ref={errorRef} role="alert" tabIndex={-1}
      className="text-meta rounded-lg border-2 border-red-500 p-4 text-[var(--brand-text)] focus:outline-2 focus:outline-offset-2 focus:outline-red-500">
      <p className="font-semibold mb-1">{tr("Sign-in could not start")}</p>
      <p>{tr(error)}</p>
    </div>}
    {shown.map(provider => {
      const linked = mode === "link" && connected.data?.includes(provider.id);
      const available = capabilities.data?.[provider.id] === true;
      const waiting = capabilities.isPending || (mode === "link" && connected.isPending);
      return <button key={provider.id} type="button"
        disabled={disabled || busy !== null || !available || linked || waiting || (mode === "link" && connected.isError)}
        title={linked ? tr("{name} is connected", { name: provider.name }) : available ? undefined : tr("{name} sign-in is not configured yet", { name: provider.name })}
        onClick={() => void start(provider)}
        className="nf-btn-sm w-full flex items-center justify-center gap-3 py-4 rounded-lg border-2 border-[var(--brand-control-border)] bg-[var(--brand-bg)] text-[var(--brand-text)] font-semibold hover:bg-[var(--brand-surface)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
        <span aria-hidden="true" className="w-6 h-6 rounded-full flex items-center justify-center text-white text-meta font-bold" style={{ backgroundColor: provider.color }}>{provider.initial}</span>
        {busy === provider.id ? tr("Opening secure sign-in…") : linked ? tr("{name} connected", { name: provider.name }) : tr(mode === "link" ? "Connect {name}" : "Continue with {name}", { name: provider.name })}
      </button>;
    })}
    {mode === "link" && capabilities.isError && <p role="alert" className="text-meta">{tr("Sign-in options could not be loaded. Refresh the page to try again.")}</p>}
    {mode === "link" && connected.isError && <p role="alert" className="text-meta">{tr("Connected accounts could not be loaded. Please sign in again.")}</p>}
  </div>;
}
