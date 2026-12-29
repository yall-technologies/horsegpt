// The one place this browser keeps its answer about usage tracking: "1" yes, "0" no, nothing yet.
// The cookie notice and Settings both write it; analytics listens, so a change counts at once, in every open tab.
const KEY = "hg-cookie-notice-ok";
const listeners = new Set<() => void>();
export type AnalyticsChoice = "on" | "off";

// When the browser blocks storage the answer can't be kept, so it is held here until the page is closed or reloaded.
let thisVisit: AnalyticsChoice | null = null;

/** What the person picked in this browser, or null when they haven't picked yet. */
export function analyticsChoice(): AnalyticsChoice | null {
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) return v === "0" ? "off" : "on";
  } catch { /* storage blocked: use this visit's answer */ }
  return thisVisit;
}

export function saveAnalyticsChoice(choice: AnalyticsChoice): void {
  try {
    localStorage.setItem(KEY, choice === "off" ? "0" : "1");
    thisVisit = null;
  } catch { thisVisit = choice; }
  listeners.forEach((fn) => fn());
}

/** Calls back when the answer changes here or in another tab. Returns the way to stop listening. */
export function onAnalyticsChoice(fn: () => void): () => void {
  const otherTab = (e: StorageEvent) => { if (e.key === KEY || e.key === null) fn(); };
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

/** On until the person says no (the owner, Dec 29 2026), and always off when their browser says no for them. */
export const analyticsAllowed = (): boolean => !browserSaysNo() && analyticsChoice() !== "off";
