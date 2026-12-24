"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { BrandLogo } from "@/components/brand";
import { isExternal, useSiteContent } from "@/lib/site-content";
import { SOCIAL_PROFILES } from "@/lib/social";

const GREEN = "#184E4A";
const LINEN = "#F2EFEA";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Discover",
    links: [
      { label: "Explore Events", href: "/explore?view=events" },
      { label: "Events in Brussels", href: "/events/brussels" },
      { label: "Events by City", href: "/events" },
      // PARKED 2026-08-14 (MVP) — communities are deferred to Phase 2.
      // { label: "Communities", href: "/explore?view=communities" },
    ],
  },
  {
    title: "For Organisers",
    links: [
      { label: "Create Event", href: "/organizer/create" },
      { label: "Organizer Console", href: "/organizer/events" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Help", href: "/help" },
      { label: "Privacy Policy", href: "/privacy-policy" },
      { label: "Terms & Conditions", href: "/terms-and-conditions" },
    ],
  },
];

function FooterLink({ href, label }: { href: string; label: string }) {
  const tr = useT();
  return (
    <Link
      href={href}
      className="text-meta no-underline transition-opacity hover:opacity-70 max-sm:py-2"
      style={{ color: LINEN }}
    >
      {tr(label)}
    </Link>
  );
}

/** The built-in tagline; the console's "Footer" form starts from it. */
export const DEFAULT_FOOTER_TAGLINE = "Find events and experiences near you.";

// Social links come from the admin console (/admin/content → "Footer"); an
// unset one keeps its icon pointing nowhere, as before.
function SocialLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  // No URL set in /admin/content → no icon (placeholder "#" links stay parked).
  if (!href) return null;
  const external = isExternal(href);
  return (
    <Link href={href} aria-label={label} className="transition-opacity hover:opacity-70" style={{ color: LINEN }}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </Link>
  );
}

export function Footer() {
  const tr = useT();
  const footer = useSiteContent().footer;
  return (
    <footer style={{ backgroundColor: GREEN, color: LINEN }}>
      {/* Tablet = laptop (Gautham, 2026-12-02): every layout step is at `sm`, so
          640+ gets the laptop footer; only the phone layout below differs. */}
      <div className="px-4 sm:px-6 lg:px-12 py-8 sm:py-12">
        <div className="flex flex-col gap-6 sm:gap-10 sm:flex-row sm:justify-between">
          {/* Brand — footer is a fixed deep-green block, so the logo stays linen. */}
          <div className="max-w-sm max-sm:order-last max-sm:max-w-none max-sm:flex max-sm:flex-row-reverse max-sm:items-center max-sm:justify-between max-sm:gap-4">
            <BrandLogo markSize={55} gap={16} compactMarkSize={32} compactGap={10} className="nf-logo-phone-only shrink-0" style={{ color: LINEN }} />
            {/* Phone: the taglines run as ONE paragraph on the left and a smaller
                logo + wordmark sits against the right edge (row-reverse +
                justify-between). From sm, stacked under the logo as on laptop. */}
            <div className="min-w-0">
            <p className="mt-3 max-sm:mt-0 max-sm:inline text-meta leading-relaxed" style={{ color: "rgba(242,239,234,0.75)" }}>
              {/* PARKED 2026-08-14 (MVP) — was "…find events, communities, and experiences near you." */}
              {tr(footer?.tagline || DEFAULT_FOOTER_TAGLINE)}
            </p>{" "}
            <p className="mt-3 max-sm:mt-0 max-sm:inline text-meta leading-relaxed" style={{ color: "rgba(242,239,234,0.75)" }}>
              {tr("Developed and powered by MetaInsights BV.")}
            </p>
            </div>
          </div>

          {/* Link columns */}
          {/* Phone: one column per row, links in one wrapping row under the heading.
              PARKED 2026-12-01: the min-[420px]:grid-cols-2 step (one column per row now). */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-14">
            {COLUMNS.map((col) => (
              <div key={col.title} className="flex flex-col gap-3">
                <p className="text-meta font-bold uppercase tracking-wide" style={{ color: "rgba(242,239,234,0.6)" }}>
                  {tr(col.title)}
                </p>
                <div className="flex flex-row flex-wrap gap-x-4 gap-y-2 sm:flex-col sm:flex-nowrap sm:gap-3">
                  {col.links.map((l) => (
                    <FooterLink key={l.label} href={l.href} label={l.label} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom row */}
        <div
          className="mt-6 sm:mt-10 pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          style={{ borderTop: "1px solid rgba(242,239,234,0.18)" }}
        >
          <p className="text-meta" style={{ color: "rgba(242,239,234,0.7)" }}>
            {tr("© {n} MetaInsights BV. All rights reserved.", { n: new Date().getFullYear() })}
          </p>
          <div className="flex items-center gap-4">
            {/* Social icons */}
            <SocialLink href={footer?.x_url || SOCIAL_PROFILES.x} label={tr("Twitter / X")}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
            </SocialLink>
            <SocialLink href={footer?.instagram_url || SOCIAL_PROFILES.instagram} label={tr("Instagram")}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0 1.802c-3.15 0-3.522.012-4.76.069-2.39.109-3.514 1.234-3.623 3.623-.057 1.238-.069 1.61-.069 4.743 0 3.155.012 3.522.069 4.76.109 2.388 1.232 3.514 3.623 3.623 1.238.057 1.61.069 4.76.069 3.149 0 3.522-.012 4.76-.069 2.388-.109 3.514-1.234 3.622-3.623.057-1.238.069-1.605.069-4.76 0-3.149-.012-3.522-.069-4.743-.108-2.389-1.232-3.514-3.622-3.623-1.238-.057-1.611-.069-4.76-.069zm0 3.064a5.97 5.97 0 100 11.94 5.97 5.97 0 000-11.94zm0 9.852a3.882 3.882 0 110-7.764 3.882 3.882 0 010 7.764zm6.406-10.845a1.396 1.396 0 11-2.792 0 1.396 1.396 0 012.792 0z" /></svg>
            </SocialLink>
            <SocialLink href={footer?.linkedin_url || SOCIAL_PROFILES.linkedin} label={tr("LinkedIn")}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
            </SocialLink>
          </div>
        </div>
      </div>
    </footer>
  );
}
