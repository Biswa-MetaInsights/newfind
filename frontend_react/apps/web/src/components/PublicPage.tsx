// The shell of a server-rendered public page: navbar, the capped column with its
// heading, and the footer. `lang` marks a page whose copy is not English.
import type { ReactNode } from "react";
import { Navbar } from "@/components/navbar/Navbar";
import { Footer } from "@/components/Footer";
import { GUTTERS, PAGE_MAX_WIDTH } from "@/lib/layout";

/** An outline link that reads as a button, like the filter chips on home. */
export const LINK_CHIP =
  "inline-flex items-center rounded-lg border-2 px-3 py-2 text-control font-semibold transition-colors " +
  "border-[var(--brand-control-border)] text-[var(--brand-text)] " +
  "hover:border-[var(--brand-green)] hover:bg-[var(--brand-green)] hover:text-[var(--brand-on-green)] " +
  "aria-[current=page]:border-[var(--brand-green)] aria-[current=page]:bg-[var(--brand-green)] aria-[current=page]:text-[var(--brand-on-green)]";

export const PAGE_HEADING = { fontSize: "clamp(26px, 3.2vw, 38px)", color: "var(--brand-text)" };

export function PublicPage({ heading, intro, lang, children }: { heading: ReactNode; intro: ReactNode[]; lang?: string; children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--brand-bg)" }}>
      <Navbar />
      <main lang={lang} className={`flex-1 w-full py-6 lg:py-10 ${GUTTERS}`} style={{ maxWidth: PAGE_MAX_WIDTH, margin: "0 auto" }}>
        <h1 className="font-extrabold tracking-[-0.5px] leading-tight" style={PAGE_HEADING}>{heading}</h1>
        <div className="mt-3 flex max-w-[760px] flex-col gap-3">
          {intro.map((p, i) => <p key={i} className="text-body" style={{ color: "var(--brand-hint)" }}>{p}</p>)}
        </div>
        {children}
      </main>
      <Footer />
    </div>
  );
}
