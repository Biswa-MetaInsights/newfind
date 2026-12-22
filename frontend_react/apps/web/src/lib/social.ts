// NewFind's own public profiles. The footer icons and the Organization
// structured data (`sameAs`, lib/seo.ts) both read this, so a profile is added
// once. ⚠️ Only a profile that EXISTS and is ours: search engines treat `sameAs`
// as a claim of identity. A link saved in /admin/content wins in the footer.
export const SOCIAL_PROFILES: Record<"x" | "instagram" | "linkedin" | "facebook" | "tiktok", string> = {
  x: "",
  instagram: "",
  linkedin: "",
  facebook: "",
  tiktok: "",
};
