"use server";
import { getTz } from "@core/config/tz";
import { loadItem, saveItem, setAlerts, type SaveScope } from "../data/item-data";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { parseItemForm } from "../domain/item-form";
import { onPlannedDate } from "../domain/moved-day";
import { clip, isUuid } from "../domain/reminder-parse";
import { onSeriesStart } from "../domain/when";
import { GONE, type SavedItem } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

const ID_MAX = 40;
const SCOPE_MAX = 4;

export async function saveItemAction(_: SavedItem | null, f: FormData): Promise<SavedItem> {
  return runAction(async () => {
    const id = clip(String(f.get("id") ?? ""), ID_MAX), at = clip(String(f.get("at") ?? ""), ID_MAX), scope = clip(String(f.get("scope") ?? "all"), SCOPE_MAX);
    if (!isUuid(id) || Number.isNaN(Date.parse(at))) return GONE;
    if (scope !== "all" && scope !== "from" && scope !== "one") return { ok: false, message: "Pick which dates to change." };
    const tz = await getTz();
    const [rules, { item }] = await Promise.all([loadDaysheetRules(), loadItem(id, at)]);
    if (!item) return GONE;
    const p = parseItemForm(onPlannedDate(f, item, scope, tz), tz, rules);
    if (!p.ok) return p;
    // Every date turned into a single one goes on the day that was picked; a plan that goes on repeating keeps its own first day.
    const whole = scope === "all" && item.repeat.freq !== "none" && p.value.repeat.freq !== "none";
    const v = whole ? { ...p.value, ...onSeriesStart(p.value, item.occursAt, item.startsAt, tz) } : p.value;
    const r = await saveItem(id, item.occursAt, scope satisfies SaveScope, v);
    if (!r.ok) return { ok: false, message: r.error };
    const a = await setAlerts(r.id, p.value.alerts, p.value.people);
    refreshDay();
    return { ok: true, id: r.id, at: p.value.startsAt, message: a.ok ? "Saved." : `Saved, but the alerts didn't change: ${a.error}` };
  });
}
