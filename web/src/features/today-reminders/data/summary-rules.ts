import "server-only";
import { liveNumbers, liveText } from "@core/policy/live";

export type SummaryRules = { lines: number; items: number; minItems: number; perDay: number };

/** The Admin numbers for the AI summary, or null while its switch is off (or not there yet). */
export async function loadSummaryRules(): Promise<SummaryRules | null> {
  try {
    if ((await liveText("daysheet_ai_summary_on")) !== "on") return null;
    const n = await liveNumbers(["daysheet_ai_summary_lines", "daysheet_ai_summary_items", "daysheet_ai_summary_min_items", "daysheet_ai_summary_per_day"] as const);
    return { lines: n.daysheet_ai_summary_lines, items: n.daysheet_ai_summary_items, minItems: n.daysheet_ai_summary_min_items, perDay: n.daysheet_ai_summary_per_day };
  } catch { return null; }
}
