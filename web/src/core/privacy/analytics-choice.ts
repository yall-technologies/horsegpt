// The one place this browser keeps its answer about usage tracking: "1" yes, "0" no, nothing yet.
// The cookie notice and Settings both write it; analytics listens, so a change counts at once, in every open tab.
const KEY = "hg-cookie-notice-ok";
const listeners = new Set<() => void>();
export type AnalyticsChoice = "on" | "off";

// When the browser won't keep the answer, it is held here until the page is closed or reloaded.
let thisVisit: AnalyticsChoice | null = null;

/** False when this browser blocks storage or has no room left. A no would be forgotten on the next page, so nothing is counted there at all. */
export function answerCanBeKept(): boolean {
  try {
    if (localStorage.getItem(KEY) !== null) return true;
    localStorage.setItem(`${KEY}-try`, "1");
    localStorage.removeItem(`${KEY}-try`);
    return true;
  } catch { return false; }
}

/** What the person picked in this browser, or null when they haven't picked yet. */
export function analyticsChoice(): AnalyticsChoice | null {
  if (thisVisit) return thisVisit;
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) return v === "0" ? "off" : "on";
  } catch { /* storage blocked: no answer was kept */ }
  return null;
}

export function saveAnalyticsChoice(choice: AnalyticsChoice): void {
  try {
    localStorage.setItem(KEY, choice === "off" ? "0" : "1");
    thisVisit = null;
  } catch {
    thisVisit = choice;
    try { localStorage.removeItem(KEY); } catch { /* storage blocked: nothing older was kept */ }
  }
  listeners.forEach((fn) => fn());
}

/** Calls back when the answer changes here or in another tab. Returns the way to stop listening. */
export function onAnalyticsChoice(fn: () => void): () => void {
  const otherTab = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    thisVisit = null; // a newer answer from another tab
    fn();
  };
  listeners.add(fn);
  window.addEventListener("storage", otherTab);
  return () => { listeners.delete(fn); window.removeEventListener("storage", otherTab); };
}

const YES = new Set<unknown>([true, 1, "1", "yes"]);
type Signals = { doNotTrack?: unknown; globalPrivacyControl?: unknown };

/** The browser itself asks sites not to track (Do Not Track or Global Privacy Control). That wins over any choice here. */
export function browserSaysNo(nav: Signals = navigator as Signals): boolean {
  return YES.has(nav.doNotTrack) || YES.has(nav.globalPrivacyControl);
}

/** On until the person says no (the owner, Dec 29 2026), and always off when their browser says no for them or can't remember a no. */
export const analyticsAllowed = (): boolean => !browserSaysNo() && answerCanBeKept() && analyticsChoice() !== "off";
