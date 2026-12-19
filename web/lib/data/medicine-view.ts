import "server-only";
import { dayShort, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { everyWords, isMissed, summarizePlan } from "@/lib/med-schedule";
import { clearance } from "@/lib/withdrawal";
import { getTz } from "@core/config/tz";
import { callName, listHorses } from "./care";
import { listDoses, listPlans, type Plan } from "./health";
import { givenDoses, listAllPlans, recentGiven } from "./medicine";
import { listInventory } from "./inventory";
import { stockForDrug } from "@/lib/inventory-math";
import type { PlanView } from "@/components/health/meds-panel";

const ROUTE: Record<string, string> = { oral: "by mouth", im: "shot in the muscle", iv: "into the vein", sq: "under the skin", topical: "on the skin", joint: "into a joint", eye: "in the eye", other: "" };

/** Plans (one horse, or every horse) with their doses, who gave each, missed flags, next 3 doses, and competition clearance. */
export async function planViews(horseId: string | null): Promise<{ plans: PlanView[]; state: "ok" | "missing" | "error"; failed: boolean; horses: { id: string; name: string }[] }> {
  const tz = await getTz();
  const today = todayIn(tz);
  const [horsesRes, plansRes] = await Promise.all([listHorses(), horseId ? listPlans(horseId) : listAllPlans()]);
  const horses = horsesRes.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const names = new Map(horses.map((h) => [h.id, h.name]));
  const plans: Plan[] = plansRes.rows.filter((p) => names.has(p.animalId));
  const [{ doses, failed }, given, inv, recent] = await Promise.all([listDoses(plans), givenDoses([...new Set(plans.map((p) => p.animalId))]), listInventory(), recentGiven(120)]);
  const now = Date.now();
  const out: PlanView[] = plans.map((p) => {
    const ds = doses.get(p.id) ?? [];
    const sum = summarizePlan(ds.map((d) => ({ ...d })), p.everyHours, now, 3);
    const label = (iso: string) => `${dayShort(ymdIn(iso, tz))}, ${timeIn(iso, tz)}`;
    const how = [p.dose != null ? `${p.dose}${p.doseUnit ? ` ${p.doseUnit}` : ""}` : null, p.route ? ROUTE[p.route] : null, everyWords(p.everyHours)].filter(Boolean).join(", ");
    const lastDay = recent.rows.filter((r) => r.horseId === p.animalId && r.drug.toLowerCase().includes((p.drug.toLowerCase().split(" ")[0] ?? ""))).map((r) => r.on).sort().pop() ?? (sum.lastGivenAt ? ymdIn(sum.lastGivenAt, tz) : null);
    const c = clearance(p.drug, lastDay, today);
    const stockItem = stockForDrug(p.drug, inv.rows);
    return {
      id: p.id, horseId: p.animalId, horseName: names.get(p.animalId) ?? "", drug: p.drug, how, eventId: p.eventId, notes: p.notes, dose: p.dose, unit: p.doseUnit,
      total: p.doseCount ?? ds.length, given: sum.given, missed: sum.missed, finished: sum.finished,
      next: sum.next.map((d) => ({ no: d.no, label: label(d.occursAt) })),
      doses: ds.map((d) => {
        const g = given.get(`${p.id}:${d.no}`);
        return { originalAt: d.originalAt, label: label(d.occursAt), status: d.status, no: d.no,
          missed: isMissed(d, now, p.everyHours),
          by: g?.by ?? null, givenAt: g?.at ? label(g.at) : null, note: g?.note ?? null };
      }),
      clearance: c.known ? { message: c.message, clear: c.clear, daysLeft: c.daysLeft } : { message: c.message, clear: false, daysLeft: -1 },
      stockName: stockItem?.name ?? null,
    };
  });
  return { plans: out, state: plansRes.state, failed, horses };
}
