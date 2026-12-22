import { ContentPage } from "@/components/ContentPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About NewFind",
  description: "NewFind lists online and in-person events in Brussels and across Europe, and gives organisers a place to publish and manage their own.",
  path: "/about",
});

export default function AboutPage() {
  return <ContentPage slot="page_about" />;
}
