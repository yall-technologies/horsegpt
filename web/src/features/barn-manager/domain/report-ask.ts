import { addDays, isYmd } from "../../../../lib/care-dates.ts";
import { REPORTS } from "./reports.ts";

const FIRST = REPORTS[0]!;
const BACK = 30;
/** Which report and which days an address asks for. Anything odd falls back to the last 30 days of chores. */
export function reportAsk(sp: Record<string, string>, today: string) {
  const report = REPORTS.find((r) => r.key === sp.report) ?? FIRST;
  const to = isYmd(sp.to) ? sp.to : today;
  const from = isYmd(sp.from) && sp.from <= to ? sp.from : addDays(to, -BACK);
  return { report, from, to };
}
