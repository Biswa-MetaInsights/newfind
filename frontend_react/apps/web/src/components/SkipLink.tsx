"use client";
import { useT } from "@/lib/i18n"

/**
 * "Skip to main content" — the first thing a keyboard user tabs to (issue #45).
 * Hidden until focused. Pages don't all render a <main>, so the target is found
 * at click time: the page's <main> if it has one, otherwise whatever follows the
 * first header/nav. The target takes focus, so the next Tab continues from there.
 */
export function SkipLink() {
  const tr = useT();
  function skip(event: React.MouseEvent<HTMLAnchorElement>) {
    const target =
      document.querySelector<HTMLElement>("main, [role='main']") ??
      (document.querySelector("header, nav")?.nextElementSibling as HTMLElement | null);
    if (!target) return;
    event.preventDefault();
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }

  return (
    <a
      href="#main-content"
      onClick={skip}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:px-4 focus:py-3 focus:font-semibold focus:outline-2 focus:outline-offset-2 bg-[var(--brand-green)] text-[var(--brand-on-green)] focus:outline-[var(--brand-green)]"
    >
      {tr("Skip to main content")}
    </a>
  );
}
