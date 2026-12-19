// Server wrapper for the (client) Explore page: its only job is metadata.
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Explore events near you · NewFind",
  description:
    "Browse upcoming online and in-person events across Europe by city, date and category: tech meetups, workshops, concerts, networking and more. Free to use.",
  alternates: { canonical: "/explore" },
  openGraph: {
    title: "Explore events near you · NewFind",
    description: "Browse upcoming online and in-person events by city, date and category.",
    url: "/explore",
    siteName: "NewFind",
    type: "website",
    images: [{ url: "/brand/newfind-og-1200x630.png", width: 1200, height: 630, alt: "NewFind" }],
  },
};

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children;
}
