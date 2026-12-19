import { PLAN_LIMIT_FIELDS, PRIORITY_CHOICES } from "./plan-limit-fields.ts";
import type { PlanLimitKey, PlanLimitRow } from "./plan-limit-row.ts";

type Patch = Partial<Record<PlanLimitKey, number | boolean | string | null>>;
const MAX_COUNT = 1_000_000;

/** Reads the typed limits and returns only what changed, or the first problem in plain words. Pure: safe on the phone. */
export function parsePlanLimits(before: PlanLimitRow, read: (key: string) => string | null): { patch: Patch } | { error: string } {
  const patch: Patch = {};
  for (const f of PLAN_LIMIT_FIELDS) {
    const text = (read(f.key) ?? "").trim();
    let value: number | boolean | string | null;
    if (f.kind === "on-off") {
      if (text !== "true" && text !== "false") return { error: `${f.label}: pick on or off.` };
      value = text === "true";
    } else if (f.kind === "priority") {
      if (!PRIORITY_CHOICES.some((c) => c.value === text)) return { error: `${f.label}: pick one of the choices.` };
      value = text;
    } else if (f.kind === "count-or-all" && text === "") {
      value = null;
    } else {
      if (!/^\d+$/.test(text) || Number(text) > MAX_COUNT) return { error: `${f.label}: type a whole number from 0 to ${MAX_COUNT.toLocaleString("en-US")}.` };
      value = Number(text);
    }
    if (value !== before[f.key]) patch[f.key] = value;
  }
  return { patch };
}
