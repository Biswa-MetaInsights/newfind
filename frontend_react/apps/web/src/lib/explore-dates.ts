/** Explicit date bounds win, including empty bounds in shared all-events links. */
export function initialExploreDates(params: Pick<URLSearchParams, "get" | "has">, today: string): [string, string] {
  if (params.has("date_from") || params.has("date_to")) {
    return [params.get("date_from") ?? "", params.get("date_to") ?? ""];
  }
  const upcoming = params.get("free") === "true" || params.get("event_type") === "Online";
  return [upcoming ? today : "", ""];
}
