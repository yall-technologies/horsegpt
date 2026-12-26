// Plain words for the watch list, the alerts and the evening report. The keys are the ones the database writes.
const WATCH: Record<string, string> = {
  tickets_late: "Help tickets waiting too long",
  reports_waiting: "Reports waiting for a look",
  legal_late: "Legal letters waiting too long",
  looks_waiting: "Second looks waiting",
  dlq_open: "Record updates that failed to go through",
  api_error: "AI answers that failed in the last day",
  health_ai: "AI spending at or over the monthly limit",
  graph_drift: "Record links to fix",
};
const WATCH_HREF: Record<string, string> = {
  tickets_late: "/admin/support", reports_waiting: "/admin/reports", legal_late: "/admin/legal", looks_waiting: "/admin/second-looks",
  dlq_open: "/admin/dlq", api_error: "/admin/ai", health_ai: "/admin/ai", graph_drift: "/admin/pathways",
};
const OVER = "health_ai"; // this one counts how many times over the limit, which reads better as yes or no

export const watchWords = (key: string, fallback = "Something to check") => WATCH[key] ?? fallback;
export const watchAmount = (key: string, amount: number) => (key === OVER ? (amount > 0 ? "Yes" : "No") : amount.toLocaleString("en-US"));
/** Where a count stands against its alert limit. A yes or no line has no number to compare. */
export function limitWords(w: { rule_key: string; amount: number; threshold: number; enabled: boolean }): string {
  if (!w.enabled) return "Alert is off.";
  if (w.rule_key === OVER) return w.amount >= w.threshold ? "An alert is sent." : "Alerts when this turns to Yes.";
  if (w.amount > w.threshold) return `Over the alert limit of ${w.threshold}.`;
  return w.amount === w.threshold ? `At the alert limit of ${w.threshold}.` : `Alerts when it reaches ${w.threshold}.`;
}

export type AlertWords = { text: string; href: string | null };
/** A stored alert in plain words. Watch alerts are keyed "name:day" and end in ": count"; others keep their own message. */
export function alertWords(periodKey: string, message: string): AlertWords {
  const key = periodKey.split(":")[0] ?? "";
  const known = WATCH[key];
  if (!known) return { text: message, href: null };
  const count = /:\s*(\d+)$/.exec(message)?.[1];
  return { text: count && key !== OVER ? `${known}: ${Number(count).toLocaleString("en-US")}` : known, href: WATCH_HREF[key] ?? null };
}

const FIELDS: readonly (readonly [string, string])[] = [
  ["new_members", "New members"], ["new_tickets", "New help tickets"], ["open_tickets", "Help tickets still open"],
  ["answered", "Replies sent by staff"], ["new_suggestions", "New suggestions"], ["ai_answers", "Times the AI was used"],
  ["ai_month_usd", "AI cost so far this month"], ["rule_changes", "Rule changes"], ["alerts", "Alerts raised"], ["links_to_fix", "Record links to fix"],
];
const MONEY = "ai_month_usd";

export type ReportLine = { key: string; label: string; value: string; change: string | null };
export type ReportParts = { day: ReportLine[]; waiting: ReportLine[] };

const numberAt = (body: unknown, key: string): number | null => {
  const v = body && typeof body === "object" ? (body as Record<string, unknown>)[key] : undefined;
  return typeof v === "number" ? v : null;
};
const show = (key: string, n: number) =>
  key === MONEY ? n.toLocaleString("en-US", { style: "currency", currency: "USD" }) : watchAmount(key, n);

export function changeWords(key: string, now: number, before: number | null, since: string): string | null {
  if (before === null) return null;
  const by = Math.round(Math.abs(now - before) * 100) / 100;
  if (by === 0) return `Same as ${since}`;
  const way = now > before ? "Up" : "Down";
  if (key === OVER) return `${way} from ${since}`;
  return `${way} ${show(key, by)} from ${since}`;
}

/** One report as lines, each compared with the earlier report (named by `since`) when there is one. */
export function reportLines(body: unknown, before: unknown, since: string): ReportParts {
  const line = (key: string, label: string, from: unknown, was: unknown): ReportLine[] => {
    const now = numberAt(from, key);
    return now === null ? [] : [{ key, label, value: show(key, now), change: changeWords(key, now, numberAt(was, key), since) }];
  };
  const waitingIn = (b: unknown) => (b && typeof b === "object" ? (b as { waiting?: unknown }).waiting : undefined);
  const waiting = waitingIn(body);
  const keys = waiting && typeof waiting === "object" ? Object.keys(waiting).filter((k) => k in WATCH) : [];
  return {
    day: FIELDS.flatMap(([k, label]) => line(k, label, body, before)),
    waiting: keys.flatMap((k) => line(k, watchWords(k), waiting, waitingIn(before))),
  };
}
