import type { Result } from "../components/run-clock-core";
import type { RunMark } from "./run-types";

const MS = 1000;
const ms = (s: number) => Math.round(s * MS);
/** What the frame-by-frame timer found, as the crossings a run keeps. A barrel's own mark is the middle of its turn;
 * going in and coming out are the horse's front crossing the line through the barrel. */
export function marksFrom(result: Result): RunMark[] {
  const mark = (spot: string, t: number, plusMinus: number): RunMark =>
    ({ part: "nose", spot, at_ms: ms(t), plus_minus_ms: Math.max(1, ms(plusMinus)), x: null, y: null, how: "found" });
  const turns = result.barrels.flatMap((b, k) => (b?.found && b.entrance && b.exit
    ? [mark(`b${k + 1}`, b.t, b.plusMinus), mark(`b${k + 1}_in`, b.entrance.t, b.entrance.plusMinus), mark(`b${k + 1}_out`, b.exit.t, b.exit.plusMinus)] : []));
  return [mark("start", result.start.t, result.start.plusMinus), ...turns, mark("finish", result.finish.t, result.finish.plusMinus)];
}
