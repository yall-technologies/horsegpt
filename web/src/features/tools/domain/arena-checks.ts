// Plain-words problems with a barrel layout, against an association's own minimums (Admin settings, from their rulebooks).
import { TOOLS_DEFAULTS, type Association, type BarrelRules } from "../config/tools-defaults.ts";
import { fromFt, numbers, round1, type Layout } from "./arena.ts";

export const ASSOCIATIONS: { key: Association; label: string }[] = [{ key: "wpra", label: "WPRA" }, { key: "nbha", label: "NBHA" }];

export function checkBarrels(l: Layout, rules: BarrelRules = TOOLS_DEFAULTS.barrels.wpra): string[] {
  const u = l.unit;
  const least = { side: round1(fromFt(rules.side, u)), back: round1(fromFt(rules.back, u)), stop: round1(fromFt(rules.stop, u)), line: round1(fromFt(rules.line, u)) };
  const out: string[] = [];
  const no = numbers(l.elements);
  const barrels = l.elements.flatMap((e, i) => (e.type === "barrel" ? [{ e, no: no[i] }] : []));
  for (const b of barrels) {
    const side = round1(Math.min(b.e.x, l.width - b.e.x));
    if (side < least.side) out.push(`Barrel ${b.no} is ${side} ${u} from the side fence. Leave at least ${least.side} ${u}.`);
    if (round1(b.e.y) < least.back) out.push(`Barrel ${b.no} is ${round1(b.e.y)} ${u} from the back fence. Leave at least ${least.back} ${u}.`);
  }
  const start = l.elements.find((e) => e.type === "start");
  if (start) {
    const stop = round1(l.length - start.y);
    if (stop < least.stop) out.push(`There are ${stop} ${u} to stop after the line. Leave at least ${least.stop} ${u}.`);
    const first = barrels[0];
    const line = first ? round1(Math.abs(start.y - first.e.y)) : least.line;
    if (line < least.line) out.push(`The start line is ${line} ${u} from the first barrel. Leave at least ${least.line} ${u}.`);
  } else if (barrels.length) out.push("There's no start line. Add one so the distances to the barrels can be checked.");
  return out;
}
