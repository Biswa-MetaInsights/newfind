"use client";

import { LanguageSelect } from "@/components/LanguageSelect";
import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authApi } from "@eventmind/api";
import { useAuthStore } from "@eventmind/store";
import type { AuthTokens } from "@eventmind/types";
import { isAxiosError } from "@eventmind/api";
import { BrandLogo } from "@/components/brand";
import { safeReturnPath } from "@/lib/organiser-signin";
import { SocialSignIn } from "@/components/SocialSignIn";

export function AuthForm({ organiser = false }: { organiser?: boolean }) {
  const tr = useT();
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const sessionExpired = useAuthStore((s) => s.sessionExpired);

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  useEffect(() => {
    if (organiser && hasHydrated && isAuthenticated) router.replace("/organizer/onboarding");
  }, [organiser, hasHydrated, isAuthenticated, router]);

  const [isLogin, setIsLogin] = useState(!organiser);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (isLogin) {
        const { data } = await authApi.login(email, password);
        setAuth(email, data as AuthTokens);
        router.push(organiser ? "/organizer/onboarding" : safeReturnPath(new URLSearchParams(window.location.search).get("next")) ?? "/");
      } else {
        await authApi.register(email, password, name);
        // auto-login after register (mirrors Flutter behaviour)
        const { data } = await authApi.login(email, password);
        setAuth(email, data as AuthTokens);
        router.push(organiser ? "/organizer/onboarding" : safeReturnPath(new URLSearchParams(window.location.search).get("next")) ?? "/");
      }
    } catch (err) {
      console.error("[Auth error]", isAxiosError(err) ? err.response?.status ?? "network" : "unexpected");
      if (isAxiosError(err)) {
        if (!err.response) {
          setError(tr("Unable to connect. Please try again."));
        } else if (isLogin && err.response.status === 401) {
          // The server gives one answer for an unknown email and a wrong
          // password, so sign-in can't be used to list who is registered.
          setError(tr("That email and password don't match. New to NewFind? Choose Sign Up below to create an account."));
        } else {
          setError(typeof err.response.data?.detail === "string" ? err.response.data.detail : tr("Please check the form and try again."));
        }
      } else {
        setError(String(err));
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-[100dvh] flex-col" style={{ backgroundColor: "var(--brand-bg)" }}>
      {/* Top bar and panel photo removed 2026-11-17 (Gautham): a page used for ~10 s should be simple
          and reliable. "Back to home" floats top-right; the logo stays the way home. */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-6 lg:right-20">
      <Link href="/" className="inline-flex min-h-11 items-center rounded-lg px-2 text-body font-bold text-[var(--brand-text)] underline underline-offset-4 decoration-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-green)]">
        {tr("Back to home")}
      </Link>
      <LanguageSelect />
      </div>
      <div className="flex flex-1">
      <div className="relative hidden overflow-hidden lg:flex lg:flex-1 items-center justify-center p-16"
        style={{ backgroundColor: "var(--brand-green)", color: "var(--brand-on-green)" }}>
        <div className="relative z-10 max-w-md">
          <Link href="/" aria-label={tr("NewFind — home")} className="inline-block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4">
            <BrandLogo markSize={70} gap={14} className="mb-6 lg:mb-10" />
          </Link>
          <h1 className="text-display font-extrabold leading-tight mb-6">
            {tr("Unlock Your Next")}<br />{tr("Great Experience.")}
          </h1>
          <p className="text-title leading-relaxed">
            {tr("Discover AI summits, tech workshops, and networking events near you.")}
          </p>
        </div>
      </div>

      {/* Right panel — auth form */}
      <div className="flex flex-1 items-center justify-center px-4 sm:px-6 py-8 lg:py-12 lg:px-20" style={{ backgroundColor: "var(--brand-bg)" }}>
        <div className="w-full max-w-md">
          <Link href="/" aria-label={tr("NewFind — home")} className="mb-5 lg:mb-8 inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-green)] lg:hidden">
            <BrandLogo markSize={44} gap={12} style={{ color: "var(--brand-logo)" }} />
          </Link>
          <h2 className="text-heading font-bold text-[var(--brand-text)] mb-3">
            {organiser ? (isLogin ? tr("Organiser sign in") : tr("Sign up as an organiser")) : (isLogin ? tr("Welcome Back") : tr("Create Account"))}
          </h2>
          <p className="text-[var(--brand-hint)] mb-6 lg:mb-10">
            {/* PARKED 2026-08-14 (MVP) — the sign-up line read "Join the EventMind
                community to start your journey." One edit drops both the word
                community (deferred to Phase 2) and the retired internal brand
                name. */}
            {organiser ? tr("Create your account, then add your organisation details.") : isLogin
              ? tr("Sign in to access your dashboard and event tickets.")
              : tr("Create an account to start joining events.")}
          </p>

          <form onSubmit={handleSubmit} className="space-y-6">
            {!isLogin && (
              <Field label={tr("Full Name")} htmlFor="auth-name">
                <input
                  id="auth-name"
                  name="name"
                  autoComplete="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr("Your full name")}
                  className={inputCls}
                />
              </Field>
            )}

            <Field label={tr("Email Address")} htmlFor="auth-email">
              <input
                id="auth-email"
                name="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputCls}
              />
            </Field>

            <Field label={tr("Password")} htmlFor="auth-password">
              <input
                id="auth-password"
                name="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                type="password"
                required
                minLength={isLogin ? 8 : 10}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputCls}
              />
            </Field>

            {error && (
              <p role="alert" className="text-red-500 text-meta">{tr(error)}</p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="nf-btn w-full py-3 rounded-lg bg-[var(--brand-green)] text-[var(--brand-on-green)] text-control font-bold
                         hover:bg-[var(--brand-green-hover)] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? tr("Please wait…") : isLogin ? tr("Sign In") : tr("Sign Up")}
            </button>
          </form>
          {isLogin&&<Link href="/forgot-password" className="nf-hit block mt-5 text-meta underline">{tr("Forgot your password?")}</Link>}

          <div className="mt-5 lg:mt-8 text-center">
            <button
              disabled={isLoading}
              onClick={() => { setIsLogin(!isLogin); setError(null); }}
              className="nf-hit text-[var(--brand-hint)] font-semibold hover:text-[var(--brand-green)] transition-colors"
            >
              {isLogin
                ? tr("Don't have an account? Sign Up")
                : tr("Already have an account? Sign In")}
            </button>
          </div>

          {sessionExpired && <p role="alert" className="mb-4 text-[var(--brand-text)]">{tr("Your session has expired. Please sign in again to continue.")}</p>}
          <SocialSignIn disabled={isLoading} organiser={organiser} />
          <div className="mt-5 text-center">
            <Link href={organiser ? "/auth" : "/auth/organizer"} className="nf-hit inline-flex items-center py-3 font-semibold text-[var(--brand-text)] underline underline-offset-4">
              {organiser ? tr("Join as an attendee") : tr("Become an organiser")}
            </Link>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

const inputCls =
  "nf-input w-full text-control px-4 py-3 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-text)] " +
  "placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-green)]/30 " +
  "focus:border-[var(--brand-green)] transition-colors";

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  const tr = useT();
  return (
    // Label beside its input at every width (Biswajith, 2026-12-01).
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3">
      <label htmlFor={htmlFor} className="text-meta font-bold text-[var(--brand-text)]">{tr(label)}</label>
      {children}
    </div>
  );
}
