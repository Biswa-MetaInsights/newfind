import { ContentPage } from "@/components/ContentPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About NewFind",
  description: "Discover online and in-person events with NewFind, and publish and manage your own as an organiser.",
  path: "/about",
});

export default function AboutPage() {
  return <ContentPage slot="page_about" />;
}
