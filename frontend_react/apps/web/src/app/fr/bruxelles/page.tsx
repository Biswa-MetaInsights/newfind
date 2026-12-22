import { BrusselsTranslated, brusselsMetadata } from "@/components/BrusselsTranslated";

export const revalidate = 1800;
export const generateMetadata = () => brusselsMetadata("fr");

export default function Page() {
  return <BrusselsTranslated lang="fr" />;
}
