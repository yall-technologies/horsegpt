import { uuid } from "./tracker-store";

// One key for every try of the same Start. If the answer to a try is lost, the next try carries the same key, and the server
// gives back the check-in it already started. Kept on the phone, because a rider with a weak signal often reloads the page.
const KEY = "hg-checkin-start";
let held = "";

export function startKey(): string {
  try { held = localStorage.getItem(KEY) || held; } catch { /* private mode: this page still remembers it */ }
  held ||= uuid();
  try { localStorage.setItem(KEY, held); } catch { /* as above */ }
  return held;
}

/** The check-in is on. The next Start is a new one. */
export function forgetStartKey(): void {
  held = "";
  try { localStorage.removeItem(KEY); } catch { /* as above */ }
}
