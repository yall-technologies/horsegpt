// Foaling date from the breeding date. The days are Admin settings (the usual one is shared with Breeding).
import { TOOLS_DEFAULTS, type ToolsRules } from "../config/tools-defaults.ts";

const MS_PER_DAY = 86_400_000;
const at = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const YMD_LENGTH = 10;
const toYmd = (ms: number) => new Date(ms).toISOString().slice(0, YMD_LENGTH);
const plus = (ymd: string, days: number) => toYmd(at(ymd) + days * MS_PER_DAY);
/** A real calendar day: 2026-02-30 is not one. */
export const isYmdDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(at(s)) && toYmd(at(s)) === s;

export function foalingDates(bredOn: string, lastBredOn?: string | null, days: ToolsRules["foaling"] = TOOLS_DEFAULTS.foaling) {
  if (!isYmdDate(bredOn)) return null;
  const last = lastBredOn && isYmdDate(lastBredOn) && lastBredOn >= bredOn ? lastBredOn : bredOn;
  return {
    due: plus(last, days.due), early: plus(bredOn, days.early), late: plus(last, days.late),
    daysFrom: (today: string) => Math.round((at(today) - at(bredOn)) / MS_PER_DAY),
  };
}
