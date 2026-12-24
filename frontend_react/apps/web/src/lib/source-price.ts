// ─────────────────────────────────────────────────────────────────────────────
// The price of an imported listing.
//
// The public OpenAgenda export has a free-text "conditions" line written by
// the organiser ("Tarif plein : CHF 10.- ; Tarif réduit : CHF 5.-"). The
// importer (backend/shared/free_events.py) stores price 0 and keeps that line as
// its own paragraph of the description, just before a fixed notice. This reads
// the price back out of it.
//
// ⚠️ When in doubt it returns null, which cards show as "Price not listed". A
// missing price sends people to the original page; a wrong one misleads them.
// ─────────────────────────────────────────────────────────────────────────────

import type { Event } from "@eventmind/types";
import { formatPrice } from "@/lib/currency";
import { isExternalEvent } from "@/lib/external-events";

export interface SourcePrice {
  min: number;
  max: number;
  currency: string;
  /** The source gives a starting price ("dès", "à partir de") or an extra on top of another ticket. */
  from: boolean;
}

type Imported = Pick<Event, "description" | "location" | "price" | "currency" | "source_price">;

const NOTICE = "This listing shows the next published session";

/** The conditions paragraph, or null when the listing has none. */
export function sourceConditions(description?: string | null): string | null {
  const paragraphs = (description ?? "").split("\n\n");
  const notice = paragraphs.findIndex((p) => p.startsWith(NOTICE));
  // One paragraph alone before the notice is the event's text, not its conditions.
  return notice >= 2 ? paragraphs[notice - 1] : null;
}

const NUMBER = String.raw`\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,4})?|\d+(?:[.,]\d{1,4})?`;
const SWISS_DASH = String.raw`\.?[-–—]+(?!\s*\d)`; // "25.-", "3.50.-", "120.–"
const CODE = String.raw`€|euros?\b|eur\b|chf\b`;
// "12 / 9 CHF", "6 à 22€", "12, 14 et 16 €": the earlier numbers share the currency.
const SHARED = String.raw`(?:(?:${NUMBER})\s*(?:/|-|–|à|,|et|ou)\s*)*`;
const AMOUNT = new RegExp(
  String.raw`(?<![\d.,])(?:` +
    String.raw`(?<before>€|eur|chf)\s*(?<a>${NUMBER})(?:\s*[-–]\s*(?<a2>${NUMBER}))?(?:${SWISS_DASH})?` +
    String.raw`|(?<b>${SHARED}(?:${NUMBER}))(?:${SWISS_DASH})?\s*(?<after>${CODE})(?:${SWISS_DASH})?` +
    String.raw`|(?<c>${NUMBER})${SWISS_DASH}` +
  ")", "giu");

const FREE = /^(?:entrée\s+|accès\s+|inscription\s+)?(?:gratuit(?:e|é totale)?|libre)\b(?!\s+(?:pour|jusqu|aux?|moins|avec)\b(?!\s+tous\b))/iu;
const QUALIFIED = /\b(?:pour|jusqu|aux?|moins|avec|enfants?|ans)\b/iu;
/** Amounts that are not the price of attending. */
const NOT_ENTRY = /(?:annuel(?:le)?|abonnement|location|caution|adhésion|parking)[^;|/\n]{0,30}$/iu;
const STARTING = /(?:à partir de|partir de|dès)\s*$/iu;
const EXTRA = /\+\s*(?:droit|entrée|billet)|en supplément|\+\s*\d+\s*€/iu;

const toNumber = (text: string) => Number(text.replace(/[ \u00a0\u202f]/g, "").replace(",", "."));

export function parseConditions(conditions: string, country?: string): SourcePrice | null {
  const text = conditions.replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();
  const amounts: number[] = [];
  const currencies = new Set<string>();
  let from = EXTRA.test(text);

  for (const match of text.matchAll(AMOUNT)) {
    const { before, a, a2, b, after, c } = match.groups!;
    const preceding = text.slice(0, match.index);
    // "CHF 1.19/min" is the cost of phoning the box office.
    if (/^\s*\/\s*min/iu.test(text.slice(match.index + match[0].length))) continue;
    if (NOT_ENTRY.test(preceding)) continue;
    // "25.-" with no currency is how Swiss listings write francs, and only they do.
    if (c && country !== "CH") continue;
    currencies.add(c || (before || after)?.toLowerCase() === "chf" ? "CHF" : "EUR");
    const numbers = a ? [a, a2].filter(Boolean) : c ? [c] : b.match(new RegExp(NUMBER, "gu")) ?? [];
    amounts.push(...numbers.map((n) => toNumber(n!)));
    if (STARTING.test(preceding)) from = true;
  }

  if (!amounts.length) {
    return FREE.test(text) && !QUALIFIED.test(text.replace(/\bpour\s+tous\b/giu, ""))
      ? { min: 0, max: 0, currency: country === "CH" ? "CHF" : "EUR", from: false } : null;
  }
  if (currencies.size !== 1 || amounts.some((n) => !Number.isFinite(n))) return null;
  const min = Math.min(...amounts), max = Math.max(...amounts);
  return { min, max, currency: [...currencies][0], from: from && max > 0 };
}

/** What an imported listing says it costs; null when it does not say. */
export function sourcePrice(event: Imported): SourcePrice | null {
  // The API and importer own catalogue-wide price filtering and sorting. Text
  // reading remains a fallback for older responses and saved wishlist entries.
  if (event.source_price !== undefined) return event.source_price;
  if (event.location && "source_price" in event.location) return event.location.source_price as SourcePrice | null;
  // A provider that does send a figure (Ticketmaster) needs no reading.
  const listed = Number(event.price);
  if (listed > 0) return { min: listed, max: listed, currency: event.currency ?? "EUR", from: false };
  const conditions = sourceConditions(event.description);
  const country = (event.location as Record<string, unknown> | undefined)?.country;
  return conditions ? parseConditions(conditions, typeof country === "string" ? country : undefined) : null;
}

/** "Free", "€7", "€5 – €10", "From CHF 20", or "Price not listed". */
export function sourcePriceLabel(event: Imported): string {
  const price = sourcePrice(event);
  if (!price) return "Price not listed";
  const { min, max, currency, from } = price;
  if (max === 0) return "Free";
  const money = (n: number) => formatPrice(n, currency, { decimals: !Number.isInteger(n), freeLabel: null });
  if (from) return `From ${money(min)}`;
  if (min === max) return money(min);
  // A currency written as letters is said once: "CHF 15 – 34", but "€5 – €10".
  return `${money(min)} – ${currency === "CHF" ? money(max).replace("CHF ", "") : money(max)}`;
}

/** Whether a listing's own price falls in the range; one without a price never does. */
export function sourcePriceWithin(event: Imported, min: number | null, max: number | null, currency: string): boolean {
  const price = sourcePrice(event);
  if (!price) return false;
  if (price.max === 0) return !min;
  return price.currency === currency && (min === null || price.max >= min) && (max === null || price.min <= max) && max !== 0;
}

/** ⚠️ An imported listing stores 0 whatever it costs, so it counts as free only
 *  when the source's own text says so. */
export const isConfirmedFree = (event: Event) =>
  isExternalEvent(event) ? sourcePrice(event)?.max === 0 : Number(event.price) === 0;
