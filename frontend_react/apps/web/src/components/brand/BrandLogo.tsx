import type { CSSProperties } from "react";
import { BrandMark } from "./BrandMark";
import { Wordmark } from "./Wordmark";

/**
 * Horizontal NewFind lockup — mark + wordmark on a shared baseline. Both parts
 * inherit `currentColor`, so set the colour on a wrapper (or via `color` in
 * `style`) and the whole lockup re-tints. In themed surfaces we point that at
 * the `--brand-logo` var (green in light, linen in dark); on the fixed-green
 * footer we point it at `--brand-on-green` so it stays linen in both themes.
 *
 * `compactMarkSize` / `compactGap` apply below lg (phones + tablets) through
 * the `.nf-logo` rule in globals.css; from lg up the lockup is exactly
 * `markSize` / `gap`. Omit them and the lockup is one size at every width.
 */
export function BrandLogo({
  className,
  style,
  markSize = 28,
  gap = 10,
  compactMarkSize,
  compactGap,
  title = "NewFind",
}: {
  className?: string;
  style?: CSSProperties;
  /** Height/width of the square mark in px; the wordmark scales with it. */
  markSize?: number;
  gap?: number;
  /** Mark size below lg. Defaults to `markSize`. */
  compactMarkSize?: number;
  /** Gap below lg. Defaults to `gap`. */
  compactGap?: number;
  title?: string;
}) {
  const vars = {
    "--nf-mark-lg": `${markSize}px`,
    "--nf-mark-sm": `${compactMarkSize ?? markSize}px`,
    "--nf-gap-lg": `${gap}px`,
    "--nf-gap-sm": `${compactGap ?? gap}px`,
  } as CSSProperties;
  return (
    <span
      className={`nf-logo${className ? ` ${className}` : ""}`}
      style={{ display: "inline-flex", alignItems: "center", gap: "var(--nf-gap)", ...vars, ...style }}
      aria-label={title}
    >
      <BrandMark style={{ width: "var(--nf-mark)", height: "var(--nf-mark)", flexShrink: 0 }} title={title} />
      {/* 0.58 = the wordmark-to-mark height ratio of the official horizontal
          lockup master (8.001 × 7.2491 scale ÷ 100-unit mark tile). */}
      <Wordmark style={{ height: "calc(var(--nf-mark) * 0.58)", width: "auto" }} title={title} />
    </span>
  );
}
