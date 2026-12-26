import "server-only";
import { dayShort, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listDoses } from "@/lib/data/health";
import { listInventory } from "@/lib/data/inventory";
import { givenDoses, recentGiven } from "@/lib/data/medicine";
import { stockForDrug } from "@/lib/inventory-math";
import { everyWords, isMissed, summarizePlan } from "@/lib/med-schedule";
import { clearance } from "@/lib/withdrawal";
import { getTz } from "@core/config/tz";
import type { Loaded } from "@core/data/safe";
import { healthLists } from "../data/lists";
import { healthNumbers } from "../data/numbers";
import { readPlans } from "../data/plans";
import { coursePart } from "../domain/courses";
import type { PlanView } from "../domain/plan-view";

const ROUTE: Record<string, string> = { oral: "by mouth", im: "shot in the muscle", iv: "into the vein", sq: "under the skin", topical: "on the skin", joint: "into a joint", eye: "in the eye" };
const CLEAR_DAYS = 120, NEXT_SHOWN = 3;

/** Plans (one horse, or every horse) with their doses, who gave each, missed flags, the next few doses, what's on hand, and competition clearance. */
export async function planViews(horseId: string | null): Promise<{ plans: PlanView[]; state: Loaded<unknown>["state"]; failed: boolean; horses: { id: string; name: string }[] }> {
  const tz = await getTz(), today = todayIn(tz), now = Date.now();
  const [horsesRes, plansRes, lists, numbers] = await Promise.all([listHorses(), readPlans(horseId), healthLists(), healthNumbers()]);
  const horses = horsesRes.rows.map((h) => ({ id: h.id, name: callName(h) })), names = new Map(horses.map((h) => [h.id, h.name]));
  const plans = plansRes.rows.filter((p) => names.has(p.animalId));
  const [{ doses, failed }, given, stock, recent] = await Promise.all([listDoses(plans), givenDoses([...new Set(plans.map((p) => p.animalId))]), listInventory(), recentGiven(CLEAR_DAYS)]);
  const label = (iso: string) => `${dayShort(ymdIn(iso, tz))}, ${timeIn(iso, tz)}`;
  const views = plans.map((p): PlanView => {
    const mine = doses.get(p.id) ?? [], sum = summarizePlan(mine.map((d) => ({ ...d })), p.everyHours, now, NEXT_SHOWN), first = p.drug.toLowerCase().split(" ")[0] ?? "";
    const lastOn = recent.rows.filter((r) => r.horseId === p.animalId && r.drug.toLowerCase().includes(first)).map((r) => r.on).sort().pop() ?? (sum.lastGivenAt ? ymdIn(sum.lastGivenAt, tz) : null);
    const c = clearance(p.drug, lastOn, today, lists.withdrawals);
    return {
      id: p.id, horseId: p.animalId, horseName: names.get(p.animalId) ?? "", drug: p.drug, everyHours: p.everyHours, eventId: p.eventId, notes: p.notes, dose: p.dose, unit: p.doseUnit,
      how: [p.dose != null ? `${p.dose}${p.doseUnit ? ` ${p.doseUnit}` : ""}` : null, p.route ? ROUTE[p.route] : null, everyWords(p.everyHours)].filter(Boolean).join(", "),
      total: p.doseCount ?? mine.length, given: sum.given, missed: sum.missed, finished: sum.finished, next: sum.next.map((d) => ({ no: d.no, label: label(d.occursAt) })),
      doses: mine.map((d) => {
        const g = given.get(`${p.id}:${d.no}`);
        return { originalAt: d.originalAt, label: label(d.occursAt), status: d.status, no: d.no, missed: isMissed(d, now, p.everyHours), by: g?.by ?? null, givenAt: g?.at ? label(g.at) : null, note: g?.note ?? null };
      }),
      clearance: c.known ? { message: c.message, clear: c.clear, daysLeft: c.daysLeft } : { message: c.message, clear: false, daysLeft: -1 },
      stockName: stockForDrug(p.drug, stock.rows)?.name ?? null, ...coursePart(p, plans, doses, numbers.health_refill_doses),
    };
  });
  return { plans: views, state: plansRes.state, failed, horses };
}
