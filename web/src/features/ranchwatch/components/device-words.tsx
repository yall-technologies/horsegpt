import { KIND, kindOf, SEEN, STATE, type StateKey } from "../config/limits";
import { lookOf, percentFull, type Look } from "../domain/device-now";
import { amount, whenWords } from "../domain/words";
import type { Device } from "../services/rows";

const LOOK: Record<Look, string> = { none: "No reading yet", fine: "Fine", low: "Low", high: "High", state: "Not how you want it", quiet: "Gone quiet" };
export const looksWrong = (look: Look) => look !== "none" && look !== "fine";
export const stateWord = (s: string, kind: string) => (KIND[kindOf(kind)].by === "seen" ? SEEN[s as keyof typeof SEEN] : STATE[s as StateKey]) ?? s;

/** How it is, in a word and not only a color, then the last reading and when it was. */
export function DeviceNow({ d, now, tz }: { d: Device; now: number; tz: string }) {
  const look = lookOf(d, now), full = percentFull(d), by = KIND[kindOf(d.kind)].by;
  return (
    <div className="grid gap-1">
      <p className={looksWrong(look) ? "font-semibold text-error" : "font-semibold"}>{LOOK[look]}</p>
      {d.last_at && <p className="text-[15px]">
        {by === "number" && d.last_value !== null && <span>{amount(d.last_value, d.unit)}{full !== null && `, ${full}% full`}</span>}
        {by !== "number" && d.last_state && <span>{stateWord(d.last_state, d.kind)}</span>}
        <span className="text-muted">{" · "}{whenWords(d.last_at, tz)}</span>
      </p>}
    </div>
  );
}
