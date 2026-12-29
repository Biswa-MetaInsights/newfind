// Navigation intent only: the backend still requires an organiser profile and approval.
// Bind it to the OAuth state so a different sign-in cannot inherit this intent.
type IntentStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const prefix = "newfind-organiser-signin:";
const lifetimeMs = 15 * 60 * 1000;

export function rememberOrganiserSignIn(state: string, storage: IntentStorage) {
  if (!state) throw new Error("Missing sign-in state");
  storage.setItem(prefix + state, String(Date.now()));
}

export function consumeSignInDestination(state: string, linked: boolean, getStorage: () => IntentStorage) {
  let organiser = false;
  try {
    const storage = getStorage();
    const key = prefix + state;
    const saved = storage.getItem(key);
    storage.removeItem(key);
    const age = Date.now() - Number(saved);
    organiser = !!state && saved !== null && age >= 0 && age < lifetimeMs;
  } catch {
    // Authentication has succeeded even if the browser blocks storage.
  }
  return linked ? "/dashboard?tab=profile" : organiser ? "/organizer/onboarding" : "/dashboard";
}

// Allow only known internal destinations; never trust an arbitrary redirect URL.
export function safeReturnPath(value: string | null | undefined): string | null {
  if (!value || value.length > 300 || !/^\/(?:event\/[a-zA-Z0-9-]+|chat(?:\/[a-zA-Z0-9-]+)?|dashboard)(?:\?[^#\\\\\s]*)?$/.test(value)) return null;
  return value;
}
export function rememberReturnPath(state: string, value: string | null, storage: IntentStorage) {
  const path = safeReturnPath(value);
  if (state && path) storage.setItem('newfind-return:' + state, JSON.stringify({path, at: Date.now()}));
}
export function consumeReturnPath(state: string, storage: IntentStorage): string | null {
  const key = 'newfind-return:' + state;
  const saved = storage.getItem(key); storage.removeItem(key);
  if (!state || !saved) return null;
  try { const data = JSON.parse(saved); const age = Date.now() - data.at;
    return age >= 0 && age < lifetimeMs ? safeReturnPath(data.path) : null;
  } catch { return null; }
}
