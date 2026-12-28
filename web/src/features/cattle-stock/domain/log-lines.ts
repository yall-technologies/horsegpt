import { TEXT } from "../config/limits.ts";
import { isUuid, text, whole } from "./form.ts";
import type { CareStep } from "./types.ts";

const MOST_STEPS = 20;
const num = (v: unknown, high: number) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n <= high ? n : undefined; };
const LONGEST_DAYS = 3650;

/** The steps of a saved care list, read from the form's hidden box. Anything that isn't a step is left out. */
export function readSteps(raw: string): CareStep[] {
  if (!raw) return [];
  let list: unknown;
  try { list = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.slice(0, MOST_STEPS).flatMap((x: Record<string, unknown> | null) => {
    const kind = typeof x?.kind === "string" ? x.kind.trim().slice(0, TEXT.word) : "";
    if (!x || !kind) return [];
    const word = (k: string, max: number) => (typeof x[k] === "string" && x[k].trim() ? { [k]: x[k].trim().slice(0, max) } : {});
    return [{ kind, ...word("product", TEXT.line), ...word("dose", TEXT.word), nextDays: num(x.nextDays, LONGEST_DAYS), holdDays: num(x.holdDays, LONGEST_DAYS) }];
  });
}
/** One step typed into the care form, or what is wrong with it. */
export function stepFrom(f: FormData, longestHold: number): CareStep | string {
  const kind = text(f, "kind_typed", TEXT.word) || text(f, "kind", TEXT.word), hold = whole(f, "hold_days", 0, longestHold);
  if (!kind) return "Pick what kind of care it was.";
  if (Number.isNaN(hold)) return `Days before it can be sold is a number from 0 to ${longestHold}.`;
  return { kind, product: text(f, "product") || undefined, dose: text(f, "dose", TEXT.word) || undefined, holdDays: hold ?? undefined };
}
export type WeightRow = { id: string; lb: number; score: string };
/** One animal's weight, or many from the chute as lines of "id=612:5.5". Browsers post line ends as CRLF. */
export function readWeights(f: FormData, wide: { weight: number; scoreLow: number; scoreHigh: number }): WeightRow[] | string {
  const many = String(f.get("rows") ?? "").split(/\r?\n/).filter(Boolean);
  const lines = many.length ? many : [`${text(f, "ids")}=${text(f, "lb")}:${text(f, "score")}`];
  const out: WeightRow[] = [];
  for (const line of lines) {
    const [stock = "", rest = ""] = line.split("="), [lb = "", score = ""] = rest.split(":"), pounds = Math.round(Number(lb)), s = Number(score);
    if (!isUuid(stock)) return "Pick the animal.";
    if (!(pounds >= 1 && pounds <= wide.weight)) return `Weight is in pounds, 1 to ${wide.weight.toLocaleString("en-US")}.`;
    if (score && !(s >= wide.scoreLow && s <= wide.scoreHigh)) return `Body score runs from ${wide.scoreLow} to ${wide.scoreHigh}.`;
    out.push({ id: stock, lb: pounds, score });
  }
  return out;
}
