"use client";

// ─────────────────────────────────────────────────────────────────────────────
//  The site-wide announcement strip above every page, set in the admin console
//  (/admin/content → "Announcement banner"). Renders nothing until an admin
//  turns it on, and nothing while content is loading or unreachable.
//
//  Dismissal is per browser session and per message: editing the text brings
//  the strip back for everyone who closed the old one.
// ─────────────────────────────────────────────────────────────────────────────

import { useT } from "@/lib/i18n";
import { useState } from "react";
import Link from "next/link";
import { isExternal, useSiteContent } from "@/lib/site-content";
import { GUTTERS } from "@/lib/layout";

const DISMISSED = "newfind-announcement-dismissed";

export function AnnouncementBanner() {
  const tr = useT();
  const banner = useSiteContent().announcement;
  const [dismissed, setDismissed] = useState<string | null>(() =>
    typeof window === "undefined" ? null : sessionStorage.getItem(DISMISSED),
  );
  if (!banner?.enabled || !banner.message || dismissed === banner.message) return null;

  const warning = banner.tone === "warning";
  const fill = warning ? "var(--brand-terracotta)" : "var(--brand-green)";
  const ink = warning ? "var(--brand-on-terracotta)" : "var(--brand-on-green)";
  const close = () => {
    sessionStorage.setItem(DISMISSED, banner.message);
    setDismissed(banner.message);
  };

  return (
    <div role="status" style={{ backgroundColor: fill, color: ink }}>
      <div className={`${GUTTERS} flex items-center justify-between gap-3 py-2`}>
        <p className="text-meta min-w-0">
          {tr(banner.message)}
          {banner.link_href && (
            <>
              {" "}
              <Link href={banner.link_href} className="font-semibold underline underline-offset-2"
                {...(isExternal(banner.link_href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {banner.link_label || tr("Learn more")}
              </Link>
            </>
          )}
        </p>
        <button type="button" onClick={close} aria-label={tr("Dismiss announcement")}
          className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/10 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
