import type { CoursePlan } from "../data/plans";
import { supplyOf, type Supply } from "./supply.ts";

type Counted = { status: "open" | "done" | "skipped" };
export type CoursePart = { step: { no: number; of: number } | null; supply: Supply | null; count: { planId: string; given: number } };

/** Where a plan sits in its course, and the doses on hand for the whole course. Pure, unit-tested in tests/unit/horse-health-medicine.test.mjs. */
export function coursePart(p: CoursePlan, plans: CoursePlan[], doses: ReadonlyMap<string, Counted[]>, refillAt: number): CoursePart {
  const course = p.courseId ? plans.filter((x) => x.courseId === p.courseId).sort((a, b) => (a.stage ?? 0) - (b.stage ?? 0)) : [p];
  const all = course.flatMap((x) => doses.get(x.id) ?? []), number = (s: Counted["status"]) => all.filter((d) => d.status === s).length;
  const counted = course.find((x) => x.onHand != null) ?? course[0] ?? p, given = number("done");
  return {
    step: course.length > 1 ? { no: course.indexOf(p) + 1, of: course.length } : null,
    supply: supplyOf({ onHand: counted.onHand, given, open: number("open"), refillAt }), count: { planId: counted.id, given },
  };
}
