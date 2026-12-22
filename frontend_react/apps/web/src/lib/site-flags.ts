// Optional marketing services, each off until its env var is set in the deploy
// environment (HANDOVER.md → Shipping checklist). Unset, nothing is rendered.

/** Vercel Web Analytics: cookieless page counts. Enable it in the Vercel project
 *  first. The privacy policy names it only while this is on. */
export const ANALYTICS_ENABLED = process.env.NEXT_PUBLIC_VERCEL_ANALYTICS === "1";

/** Hosted sign-up form for the weekly email (https only). */
const newsletter = process.env.NEXT_PUBLIC_NEWSLETTER_URL ?? "";
export const NEWSLETTER_URL = newsletter.startsWith("https://") ? newsletter : "";
