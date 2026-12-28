// The support desk's words and address choices. Pure (no imports) so it can be unit tested.
export const DESK_TABS = [["open", "Needs a reply"], ["waiting", "Waiting on member"], ["closed", "Closed"], ["all", "All"], ["feedback", "Tester feedback"]] as const;
export const DESK_WHO = [["me", "Mine"], ["nobody", "Nobody's"], ["all", "Everybody's"]] as const;
const WEEK = 7;
const MONTH = 30;
const QUARTER = 90;
export const DAY_CHOICES = [WEEK, MONTH, QUARTER] as const;
export const URGENCY = [["normal", "Normal"], ["high", "High"], ["urgent", "Urgent"]] as const;
export const RATINGS = [["good", "Good"], ["okay", "Okay"], ["bad", "Bad"]] as const;
export const RATING_WORD: Record<string, string> = Object.fromEntries(RATINGS);

const DEFAULT_DAYS = MONTH;
const HOURS_IN_DAY = 24;
const DAYS_SHOWN_FROM = 48;
const SEARCH_MAX = 80;
export const LABELS_MAX = 10;
export const LABEL_MIN = 2;
export const LABEL_MAX = 40;

export type DeskChoice = { tab: (typeof DESK_TABS)[number][0]; who: (typeof DESK_WHO)[number][0]; q: string; days: number };
type Raw = { status?: string; who?: string; q?: string; days?: string };

export function deskChoice(raw: Raw): DeskChoice {
  const days = Number(raw.days);
  return {
    tab: DESK_TABS.find(([k]) => k === raw.status)?.[0] ?? "open",
    who: DESK_WHO.find(([k]) => k === raw.who)?.[0] ?? "all",
    q: (typeof raw.q === "string" ? raw.q : "").trim().slice(0, SEARCH_MAX),
    days: DAY_CHOICES.find((d) => d === days) ?? DEFAULT_DAYS,
  };
}

/** The desk's address for a choice; anything left at its usual value stays out of it. */
export function deskHref(c: DeskChoice, change: Partial<DeskChoice> = {}): string {
  const n = { ...c, ...change };
  const p = new URLSearchParams();
  if (n.tab !== "open") p.set("status", n.tab);
  if (n.who !== "all") p.set("who", n.who);
  if (n.q) p.set("q", n.q);
  if (n.days !== DEFAULT_DAYS) p.set("days", String(n.days));
  const s = p.toString();
  return s ? `/admin/support?${s}` : "/admin/support";
}

export function hoursWords(hours: number | null | undefined): string {
  if (hours == null) return "No answers yet";
  if (hours < 1) return "Under 1 hour";
  if (hours >= DAYS_SHOWN_FROM) return `${Math.round(hours / HOURS_IN_DAY)} days`;
  const h = Math.round(hours);
  return h === 1 ? "1 hour" : `${h} hours`;
}

export function ratingWords(good: number, okay: number, bad: number): { main: string; sub: string | null } {
  if (good + okay + bad === 0) return { main: "No ratings yet", sub: null };
  return { main: `${good} good`, sub: `${okay} okay, ${bad} bad` };
}

export function parseLabels(typed: string): { labels: string[] } | { error: string } {
  const labels = [...new Set(typed.split(/[,\n]/).map((l) => l.trim().toLowerCase()).filter(Boolean))];
  if (labels.some((l) => l.length < LABEL_MIN || l.length > LABEL_MAX)) return { error: `Each label needs ${LABEL_MIN} to ${LABEL_MAX} letters.` };
  if (labels.length > LABELS_MAX) return { error: `Use ${LABELS_MAX} labels at most.` };
  return { labels };
}

export const isId = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export const isUrgency = (s: string) => URGENCY.some(([k]) => k === s);
export const staffWord = (role: string) => (role === "owner" ? "Owner" : "helper");
