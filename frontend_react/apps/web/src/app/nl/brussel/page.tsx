import { BrusselsTranslated, brusselsMetadata } from "@/components/BrusselsTranslated";

export const revalidate = 1800;
export const generateMetadata = () => brusselsMetadata("nl");

export default function Page() {
  return <BrusselsTranslated lang="nl" />;
}
