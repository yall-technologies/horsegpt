// The evening report as the database saves it, turned into rows of words. Pure, so it is unit tested.
export type ReportCounts = {
  joined: number; opened_app: number; first_horses: number; page_claims: number; invites_sent: number; invites_used: number;
  questions: number; ai_failed: number; ai_cost_cents: number; plan_money_cents: number;
};
export type EveningReport = {
  report_day: string; status: string;
  body: { today?: ReportCounts; week?: ReportCounts; waiting?: { reports: number; tickets: number; failed_jobs: number }; plan_month_cents?: number };
};
export type EveningRow = { label: string; today: string; week: string };

const CENTS = 100;
const LABELS: [keyof ReportCounts, string][] = [
  ["joined", "New members"], ["opened_app", "Members who opened the app"], ["first_horses", "Members with a first horse"], ["page_claims", "Pages claimed"],
  ["invites_sent", "Invites made"], ["invites_used", "Invites used"], ["questions", "AI answers"], ["ai_failed", "AI answers that failed"],
  ["ai_cost_cents", "AI cost"], ["plan_money_cents", "Plan payments"],
];
export const dollars = (cents: number) => (cents / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD" });
const words = (k: keyof ReportCounts, n: number) =>
  k.endsWith("_cents") ? dollars(n) : n.toLocaleString("en-US");

/** Today next to the last 7 days. Empty for a report made before it had numbers. */
export function eveningRows(r: EveningReport): EveningRow[] {
  const { today, week } = r.body;
  return today && week ? LABELS.map(([k, label]) => ({ label, today: words(k, today[k]), week: words(k, week[k]) })) : [];
}
