import { ContentPage } from "@/components/ContentPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Help · NewFind",
  description: "How to browse events by city, date and category, reserve a place, find your ticket and publish your own events on NewFind.",
  path: "/help",
});

export default function HelpPage() {
  return <ContentPage slot="page_help" />;
}
