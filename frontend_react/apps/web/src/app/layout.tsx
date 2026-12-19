import type { Metadata } from "next";
// ─────────────────────────────────────────────────────────────────────────────
//  APP FONT — single source of truth for the entire site's typeface.
//  To swap the font, change ONLY these two things:
//    1. the import below (e.g. `import { Inter } from "next/font/google"`)
//    2. the loader call below (`Roboto({ ... })` → `Inter({ ... })`)
//  Everything else inherits automatically via the `--font-app` CSS variable.
// ─────────────────────────────────────────────────────────────────────────────
import { Roboto, Caveat } from "next/font/google";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";
import { ChatPresence } from "@/components/ChatPresence";
// PARKED 2026-11-17 (Gautham): the dev banner is no longer shown. DevBanner.tsx stays (frontend_testing is never deleted).
// import { DevBanner } from "@/frontend_testing/DevBanner";
import { NO_FLASH_SCRIPT } from "@/lib/theme";
import { siteOrigin } from "@/lib/event-server";
import { jsonLd, siteJsonLd } from "@/lib/seo";
import "@/lib/api-config";
import "./globals.css";

const appFont = Roboto({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-app",
});

// THE ONE APPROVED EXCEPTION to "Roboto everywhere" (Gautham, 2026-11-16): the
// handwriting on the home hero's polaroid captions. Used by HeroChatCollage only.
const handFont = Caveat({
  subsets: ["latin"],
  variable: "--font-hand",
});

// PARKED 2026-08-14 (MVP) — the title/description pair below (and its two twins
// in openGraph and twitter) read "NewFind — Discover Events & Communities" /
// "…discover events, communities, and experiences near you." Communities are
// deferred to Phase 2 and the word must not reach a browser tab, a link unfurl
// or the PWA install prompt — keep this in step with public/manifest.webmanifest.
// The replacement title is Gautham's wording, not a placeholder: online/offline
// is the FORMAT axis, which is what the MVP is actually about.
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: "NewFind: find new online and offline events",
  description:
    "Discover online and in-person events near you across Europe: meetups, workshops, concerts and more, with AI-powered picks. Free to browse.",
  applicationName: "NewFind",
  // Search Console / Bing Webmaster ownership tags. Set the env vars in the
  // deploy environment; unset, no tag is emitted.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon-180.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "NewFind: find new online and offline events",
    description:
      "Discover online and in-person events near you across Europe: meetups, workshops, concerts and more, with AI-powered picks. Free to browse.",
    siteName: "NewFind",
    type: "website",
    images: [
      {
        url: "/brand/newfind-og-1200x630.png",
        width: 1200,
        height: 630,
        alt: "NewFind",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "NewFind: find new online and offline events",
    description:
      "Discover online and in-person events near you across Europe: meetups, workshops, concerts and more, with AI-powered picks. Free to browse.",
    images: ["/brand/newfind-og-1200x630.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${appFont.variable} ${handFont.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Sets data-theme before first paint so there's no light→dark flash. */}
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_SCRIPT }} />
        {/* schema.org WebSite + Organization (sitelinks search box, brand panel). */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <ThemeProvider>
          <QueryProvider>
            {/* PARKED 2026-11-17 (Gautham): DEV ONLY banner (data mode + dev flags), removed from the page.
                Re-enable: uncomment the import above and `{process.env.NODE_ENV === "development" && <DevBanner />}`. */}
            {children}
            {/* Invisible: lights the navbar chat button on new messages. */}
            <ChatPresence />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}