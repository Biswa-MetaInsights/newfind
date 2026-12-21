// Display-only reads of the access token's claims. The server re-checks every
// one of these, so never use them to protect anything — only to decide what to
// render (e.g. whether to show the admin entry in the navbar).
export function roleFromToken(token: string | null): string {
  if (!token) return "";
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role ?? ""; }
  catch { return ""; }
}
