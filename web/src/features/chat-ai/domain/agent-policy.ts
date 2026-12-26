// "Do it for me" (AI agent mode) rules. Pure: no database, no network, so it is unit tested
// (tests/unit/agent-policy.test.mjs).
//
// Same safety pattern the big assistants use (ChatGPT agent, Perplexity Comet, Gemini, MCP tool hints):
//   auto    = private to the member and undoable: saved at once, shown with an Undo button.
//   confirm = sends to someone, spends, posts publicly or deletes: nothing happens until the member taps Confirm.
//   never   = payments and cards, passwords and sign-in, deleting the account, admin tools: the AI can't do these.
// Every action runs AS the member (their own sign-in, row security), never with the service key.

const BARE_10 = 10;
const BARE_3600_000 = 3600_000;
export type Risk = "auto" | "confirm";
export type AgeGroup = "18_plus" | "13_17" | "under_13" | "unknown";
// What the action does beyond the member's own private records (drives the under-13 rule).
export type Reach = "private" | "sends" | "public" | "spends" | "deletes";

export type ActionSpec = {
  key: string; label: string; area: string; risk: Risk; reach: Reach;
  /** It starts off in Admin > AI tools: the AI hears of it only while a switched-on row there holds it. */
  startsOff?: true;
};

export const NEVER = [
  "pay, buy, bid, or enter card or bank details",
  "change a password, email, phone or sign-in",
  "delete the account",
  "use admin or moderation tools",
  "send invites or messages to people outside HorseGPT",
] as const;

export type Decision =
  | { run: "now" }
  | { run: "ask" }
  | { run: "no"; why: string };

/** Can this member's AI do this action, and does it need their tap first? */
export function decide(spec: Pick<ActionSpec, "risk" | "reach">, age: AgeGroup): Decision {
  // Under 13: only their own private records. Anything that sends, posts, spends or deletes needs a parent.
  if (age === "under_13" && spec.reach !== "private")
    return { run: "no", why: "This needs a parent's account. Ask a parent to do it with you." };
  // Age not known yet: treat as a teen (the safer side) until the account says otherwise.
  return spec.risk === "auto" && spec.reach === "private" ? { run: "now" } : { run: "ask" };
}

export type Quota = { dailyLimit: number; usedToday: number };

/** Each saved or confirmed action counts as one AI use from the plan's daily cap. A bulk action counts once. */
export function quotaLeft(q: Quota): number {
  return Math.max(0, q.dailyLimit - q.usedToday);
}

export const QUOTA_MSG = (q: Quota) =>
  `You've used today's ${q.dailyLimit} AI ${q.dailyLimit === 1 ? "use" : "uses"} on your plan. It resets within 24 hours, or pick a plan with more AI on the Plans page.`;

/** Confirm cards wait this long; after that they expire and nothing happens. */
export const CONFIRM_HOURS = 24;

export function expired(createdAt: string, now = new Date()): boolean {
  return now.getTime() - new Date(createdAt).getTime() > CONFIRM_HOURS * BARE_3600_000;
}

/** Status changes the activity log allows (the database enforces the same). */
const MOVES: Record<string, string[]> = {
  pending: ["done", "cancelled", "failed"],
  done: ["undone"],
};
export const canMove = (from: string, to: string) => (MOVES[from] ?? []).includes(to);

/** Resolve a horse the member named ("Dobe", "dobe", "Smart Little Dobe") to one of their horses. */
export function matchHorse<T extends { id: string; name: string; barnName?: string | null }>(horses: T[], said: string): T | null | "many" {
  const s = said.trim().toLowerCase();
  if (!s) return null;
  const byId = horses.find((h) => h.id === said.trim());
  if (byId) return byId;
  const exact = horses.filter((h) => h.name.toLowerCase() === s || (h.barnName ?? "").toLowerCase() === s);
  if (exact.length === 1) return exact[0] ?? null;
  if (exact.length > 1) return "many";
  const part = horses.filter((h) => h.name.toLowerCase().includes(s) || (h.barnName ?? "").toLowerCase().includes(s)
    || s.includes((h.barnName ?? "\u0000").toLowerCase()));
  if (part.length === 1) return part[0] ?? null;
  return part.length > 1 ? "many" : null;
}

/** "today", "yesterday", "2026-12-14" -> YYYY-MM-DD in the member's day. */
export function dayOf(said: string | null | undefined, today: string): string | null {
  const s = (said ?? "").trim().toLowerCase();
  if (!s || s === "today") return today;
  const d = new Date(today + "T12:00:00Z");
  if (s === "yesterday") { d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, BARE_10); }
  if (s === "tomorrow") { d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, BARE_10); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"))) return s;
  return null;
}
