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
