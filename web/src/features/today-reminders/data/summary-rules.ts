import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";

export type SummaryRules = { lines: number; items: number; minItems: number; perDay: number };

const KEYS = ["daysheet_ai_summary_on", "daysheet_ai_summary_lines", "daysheet_ai_summary_items", "daysheet_ai_summary_min_items", "daysheet_ai_summary_per_day"] as const;

const asInt = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : null);

/** The Admin numbers for the AI summary, or null while its switch is off (or not there yet). */
export async function loadSummaryRules(): Promise<SummaryRules | null> {
  try {
    const sb = supabaseService() ?? (await supabaseServer());
    const { data, error } = await sb.from("system_settings").select("key, value").in("key", [...KEYS]);
    if (error) return null;
    const byKey = new Map(((data ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, r.value]));
    if (byKey.get("daysheet_ai_summary_on") !== "on") return null;
    const lines = asInt(byKey.get("daysheet_ai_summary_lines")), items = asInt(byKey.get("daysheet_ai_summary_items"));
    const minItems = asInt(byKey.get("daysheet_ai_summary_min_items")), perDay = asInt(byKey.get("daysheet_ai_summary_per_day"));
    if (lines == null || items == null || minItems == null || perDay == null) return null;
    return { lines, items, minItems, perDay };
  } catch { return null; }
}
