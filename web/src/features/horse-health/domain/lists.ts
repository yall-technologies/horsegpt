import { isAreaSlug } from "../../../../lib/areas.ts";
import { isCareField } from "../../../../lib/care-fields.ts";
import { CARE_KINDS, isCareTab, type CareKind } from "../../../../lib/care-kinds.ts";
import { MED_TEMPLATES, SOURCES as LABEL_SOURCES, type MedTemplate } from "../../../../lib/med-templates.ts";
import { VACCINES, type Vaccine } from "../../../../lib/vaccines.ts";
import { VITALS, VITAL_KEYS, type VitalKey } from "../../../../lib/vitals.ts";
import { WITHDRAWALS, USEF_SOURCE, type Withdrawal } from "../../../../lib/withdrawal.ts";

// One line of Admin's health lists, and the lists as the screens use them. Pure, unit-tested in tests/unit/horse-health-lists.test.mjs.
export const LIST_KEYS = ["kind", "vaccine", "withdrawal", "medicine", "drug_group", "vital", "travel_rule", "body_spot"] as const;
export type ListKey = (typeof LIST_KEYS)[number];
export type ListRow = {
  id: string; list: ListKey; key: string; label: string; data: Record<string, unknown>;
  source_label: string | null; source_url: string | null; checked_on: string | null; active: boolean; sort: number;
};
export type ListSource = { label: string; url: string | null; checkedOn: string | null };
export type DrugGroup = { key: string; label: string; match: string[]; words: string };
export type TravelRule = { state: string; name: string; cogginsMonths: number | null; certificateDays: number | null; permit: boolean; note: string | null; source: ListSource | null };
export type BodySpot = { key: string; label: string; x: number; y: number };
export type VitalRange = { low: number | null; high: number | null; urgentLow: number | null; urgentHigh: number | null };
export type HealthLists = {
  kinds: CareKind[]; vaccines: Vaccine[]; withdrawals: Withdrawal[]; medicines: MedTemplate[]; drugGroups: DrugGroup[];
  vitals: Record<VitalKey, VitalRange>; travelRules: TravelRule[]; bodySpots: BodySpot[]; sources: Record<"vaccine" | "withdrawal", ListSource[]>;
};

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.toLowerCase()) : []);
const sourceOf = (r: ListRow): ListSource | null => (r.source_label ? { label: r.source_label, url: r.source_url, checkedOn: r.checked_on } : null);

function toKind(r: ListRow): CareKind | null {
  const area = text(r.data.area), tab = text(r.data.tab);
  if (!area || !isAreaSlug(area)) return null;
  return {
    key: r.key, label: r.label, area, tab: tab && isCareTab(tab) ? tab : null,
    nextMonths: number(r.data.next_months) ?? undefined, nextWeeks: number(r.data.next_weeks) ?? undefined, nextDays: number(r.data.next_days) ?? undefined,
    fields: Array.isArray(r.data.fields) ? r.data.fields.filter((f): f is string => typeof f === "string").filter(isCareField) : [],
  };
}
const toVaccine = (r: ListRow): Vaccine | null => {
  const boosterMonths = number(r.data.booster_months);
  return boosterMonths ? { key: r.key, name: r.label, core: r.data.core === true, boosterMonths, shortMonths: number(r.data.short_months) ?? undefined, shortWhy: text(r.data.short_why) ?? undefined, series: text(r.data.series) ?? "" } : null;
};
const toWithdrawal = (r: ListRow): Withdrawal | null => {
  const days = number(r.data.days), match = words(r.data.match);
  return days != null && match.length ? { key: r.key, label: r.label, days, match, note: text(r.data.note) ?? undefined } : null;
};
const toMedicine = (r: ListRow): MedTemplate | null => {
  const drug = text(r.data.drug), doses = number(r.data.doses), everyHours = number(r.data.every_hours);
  if (!drug || !doses || !everyHours) return null;
  const known = MED_TEMPLATES.find((t) => t.key === r.key);
  return { key: r.key, name: r.label, drug, route: (text(r.data.route) ?? "other") as MedTemplate["route"], dose: number(r.data.dose), unit: text(r.data.unit) ?? known?.unit ?? "", doses, everyHours,
    label: text(r.data.words) ?? "", warning: text(r.data.warning), sources: known?.sources ?? [], withdrawalKey: known?.withdrawalKey ?? null, source: sourceOf(r) } as MedTemplate;
};
const toGroup = (r: ListRow): DrugGroup | null => {
  const match = words(r.data.match), say = text(r.data.words);
  return match.length && say ? { key: r.key, label: r.label, match, words: say } : null;
};
const toRule = (r: ListRow): TravelRule | null => {
  const state = text(r.data.state);
  return state ? { state, name: r.label, cogginsMonths: number(r.data.coggins_months), certificateDays: number(r.data.cvi_days), permit: r.data.permit === true, note: text(r.data.note), source: sourceOf(r) } : null;
};
const toSpot = (r: ListRow): BodySpot | null => {
  const x = number(r.data.x), y = number(r.data.y);
  return x != null && y != null ? { key: r.key, label: r.label, x, y } : null;
};
const toRange = (d: Record<string, unknown>): VitalRange => ({ low: number(d.low), high: number(d.high), urgentLow: number(d.urgent_low), urgentHigh: number(d.urgent_high) });
const kept = <T>(rows: ListRow[], list: ListKey, make: (r: ListRow) => T | null): T[] =>
  rows.filter((r) => r.list === list && r.active).sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label)).flatMap((r) => make(r) ?? []);
const distinctSources = (rows: ListRow[], list: ListKey) => [...new Map(kept(rows, list, sourceOf).map((s) => [s.label, s])).values()];

/** What a phone with no signal, or a database without the lists yet, goes by. */
export const STARTING_LISTS: HealthLists = {
  kinds: CARE_KINDS, vaccines: VACCINES, withdrawals: WITHDRAWALS, medicines: MED_TEMPLATES, drugGroups: [], vitals: VITALS, travelRules: [], bodySpots: [],
  sources: { vaccine: [], withdrawal: [{ label: USEF_SOURCE.label, url: USEF_SOURCE.url, checkedOn: null }] },
};

export function toLists(rows: ListRow[]): HealthLists {
  if (!rows.length) return STARTING_LISTS;
  const ranges = new Map(rows.filter((r) => r.list === "vital" && r.active).map((r) => [r.key, toRange(r.data)]));
  return {
    kinds: kept(rows, "kind", toKind), vaccines: kept(rows, "vaccine", toVaccine), withdrawals: kept(rows, "withdrawal", toWithdrawal), medicines: kept(rows, "medicine", toMedicine),
    drugGroups: kept(rows, "drug_group", toGroup), travelRules: kept(rows, "travel_rule", toRule), bodySpots: kept(rows, "body_spot", toSpot),
    vitals: Object.fromEntries(VITAL_KEYS.map((k) => [k, ranges.get(k) ?? VITALS[k]])) as Record<VitalKey, VitalRange>,
    sources: { vaccine: distinctSources(rows, "vaccine"), withdrawal: distinctSources(rows, "withdrawal") },
  };
}
export const labelSourcesOf = (t: MedTemplate): ListSource[] =>
  t.source ? [t.source] : LABEL_SOURCES.filter((s) => t.sources.includes(s.id)).map((s) => ({ label: s.label, url: s.url, checkedOn: null }));
