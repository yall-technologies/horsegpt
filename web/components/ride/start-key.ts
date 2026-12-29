import { uuid } from "./tracker-store";

// One key for every try of the same Start, and which try this is. If the answer to a try is lost, the next try carries the same key,
// and the server gives back the check-in it already started. The number tells it which picks are the newest: a first try held up on
// the way can land after the second, and must not write over it. Kept on the phone, because a rider with a weak signal often
// reloads the page. A count and not the time, because a phone's clock can be changed.
const KEY = "hg-checkin-start";
let held = "";

/** The key, and the number of this try. Every call is a new try. */
export function startTry(): { key: string; number: string } {
  try { held = localStorage.getItem(KEY) || held; } catch { /* private mode: this page still remembers it */ }
  // Anything but a key with its number is thrown away: a new key can always start, a low number with an old key could be refused.
  const [, key, last] = /^([0-9a-f-]{36})\|(\d{1,5})$/i.exec(held) ?? [];
  const next = { key: key ?? uuid(), number: String(Number(last ?? 0) + 1) };
  held = `${next.key}|${next.number}`;
  try { localStorage.setItem(KEY, held); } catch { /* as above */ }
  return next;
}

/** The check-in is on. The next Start is a new one. */
export function forgetStartKey(): void {
  held = "";
  try { localStorage.removeItem(KEY); } catch { /* as above */ }
}
