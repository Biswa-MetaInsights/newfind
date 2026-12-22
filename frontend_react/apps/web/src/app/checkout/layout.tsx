// Signed-in / transactional route: kept out of search results (lib/seo.ts).
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";

export const metadata: Metadata = NO_INDEX;

export default function NoIndexLayout({ children }: { children: React.ReactNode }) {
  return children;
}
