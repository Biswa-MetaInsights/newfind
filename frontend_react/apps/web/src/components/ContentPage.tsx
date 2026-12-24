"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  A plain text page whose copy is edited in the admin console
//  (/admin/content → "About page" / "Help page"). The body is plain text: a
//  blank line starts a new paragraph. No HTML or markdown is interpreted, so
//  nothing an admin types can inject markup or break the page's styling.
// ─────────────────────────────────────────────────────────────────────────────

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { Navbar } from "@/components/navbar/Navbar";
import { Footer } from "@/components/Footer";
import { GUTTERS } from "@/lib/layout";
import { PAGE_DEFAULTS, useSiteContent } from "@/lib/site-content";

export function ContentPage({ slot }: { slot: "page_about" | "page_help" }) {
  const tr = useT();
  const page = useSiteContent()[slot] ?? PAGE_DEFAULTS[slot];
  const paragraphs = page.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--brand-bg)" }}>
      <Navbar />
      <main className={`flex-1 py-12 ${GUTTERS}`}>
        <article className="mx-auto flex max-w-[720px] flex-col gap-4">
          <h1 className="text-heading font-extrabold" style={{ color: "var(--brand-text)" }}>{tr(page.title)}</h1>
          {paragraphs.map((p, i) => (
            <p key={i} className="text-body whitespace-pre-line" style={{ color: "var(--brand-text)" }}>{tr(p)}</p>
          ))}
          {/* Fixed shortcuts under every content page (not admin-editable). */}
          <div className="mt-4 flex flex-wrap gap-4 lg:gap-6">
            <Link className="underline" href="/explore">{tr("Explore events")}</Link>
            <Link className="underline" href="/dashboard">{tr("My dashboard")}</Link>
            <Link className="underline" href="/forgot-password">{tr("Reset your password")}</Link>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
