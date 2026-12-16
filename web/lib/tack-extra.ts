// Tack, trailer and truck details kept in equipment.details (jsonb). Pure helpers, unit-tested in tests/unit/tack-extra.test.mjs.
// Blanket keys fill_g and waterproof are read by the blanket advice tool: keep those two names exactly.
import { daysBetween } from "./care-dates.ts";

export const CONDITIONS = [["new", "Like new"], ["good", "Good"], ["fair", "Fair"], ["worn", "Worn"], ["repair", "Needs repair"]] as const;
export const conditionWords = (c: string | null | undefined) => CONDITIONS.find(([k]) => k === c)?.[1] ?? null;

export type Repair = { on: string; what: string; cost?: number };
export type Lent = { to: string; on: string; due?: string };
export type GearDetails = {
  brand?: string; size?: string; fit?: string; fit_on?: string;
  value?: number; purchased_on?: string; condition?: string; cleaned_on?: string; checked_on?: string;
  repairs?: Repair[]; fill_g?: number; waterproof?: boolean; lent?: Lent | null;
  service_due?: string; registration_due?: string; vin?: string; mileage?: number;
};

const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const numOr = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

/** Read details safely from the jsonb, whatever is in it. */
export function readDetails(raw: unknown): GearDetails {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof d[k] === "string" && (d[k] as string).trim() ? (d[k] as string) : undefined);
  const lent = d.lent && typeof d.lent === "object" ? (d.lent as Record<string, unknown>) : null;
  return {
    brand: s("brand"), size: s("size"), fit: s("fit"), fit_on: isYmd(d.fit_on) ? d.fit_on : undefined,
    value: numOr(d.value), purchased_on: isYmd(d.purchased_on) ? d.purchased_on : undefined, condition: s("condition"),
    cleaned_on: isYmd(d.cleaned_on) ? d.cleaned_on : undefined, checked_on: isYmd(d.checked_on) ? d.checked_on : undefined,
    repairs: Array.isArray(d.repairs) ? (d.repairs as unknown[]).flatMap((r) => { const o = r as Record<string, unknown>; return o && isYmd(o.on) && typeof o.what === "string" ? [{ on: o.on, what: o.what, cost: numOr(o.cost) }] : []; }) : undefined,
    fill_g: numOr(d.fill_g), waterproof: typeof d.waterproof === "boolean" ? d.waterproof : undefined,
    lent: lent && typeof lent.to === "string" && isYmd(lent.on) ? { to: lent.to, on: lent.on, due: isYmd(lent.due) ? lent.due : undefined } : null,
    service_due: isYmd(d.service_due) ? d.service_due : undefined, registration_due: isYmd(d.registration_due) ? d.registration_due : undefined,
    vin: s("vin"), mileage: numOr(d.mileage),
  };
}

/** Details to store: only filled-in keys; blanket keys only for blankets. Existing unknown keys are kept. */
export function writeDetails(existing: unknown, next: GearDetails, kind: string): Record<string, unknown> {
  const base = existing && typeof existing === "object" ? { ...(existing as Record<string, unknown>) } : {};
  const known = ["brand", "size", "fit", "fit_on", "value", "purchased_on", "condition", "cleaned_on", "checked_on", "repairs", "fill_g", "waterproof", "lent", "service_due", "registration_due", "vin", "mileage"];
  for (const k of known) delete base[k];
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    if ((k === "fill_g" || k === "waterproof") && kind !== "blanket") continue;
    base[k] = v;
  }
  return base;
}

export const isVehicle = (kind: string) => kind === "trailer" || kind === "truck";

/** Total value of everything with a value (for insurance), and how many items have none. */
export function insuranceTotal(items: { details: GearDetails }[]): { total: number; counted: number; missing: number } {
  let total = 0, counted = 0, missing = 0;
  for (const i of items) { if (i.details.value != null && i.details.value > 0) { total += i.details.value; counted++; } else missing++; }
  return { total: Math.round(total * 100) / 100, counted, missing };
}

export const lentOut = <T extends { details: GearDetails }>(items: T[]) => items.filter((i) => i.details.lent);
export function lentLate(l: Lent | null | undefined, today: string): number | null {
  if (!l?.due) return null;
  const d = daysBetween(l.due, today);
  return d > 0 ? d : null;
}
export const daysSince = (ymd: string | undefined, today: string) => (ymd ? Math.max(0, daysBetween(ymd, today)) : null);
export const repairCost = (r: Repair[] | undefined) => Math.round((r ?? []).reduce((s, x) => s + (x.cost ?? 0), 0) * 100) / 100;

/** The dates on a truck or trailer that go into reminders. */
export function vehicleDueDates(d: GearDetails): { kind: "service" | "registration"; on: string; title: string }[] {
  const out: { kind: "service" | "registration"; on: string; title: string }[] = [];
  if (d.service_due) out.push({ kind: "service", on: d.service_due, title: "service due" });
  if (d.registration_due) out.push({ kind: "registration", on: d.registration_due, title: "registration due" });
  return out;
}
