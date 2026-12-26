import { DOLLAR, FIELD } from "../config/limits.ts";

export const RESULTS = [["match", "Matches the sire and the dam"], ["sire_no", "The sire does not match"], ["dam_no", "The dam does not match"], ["both_no", "Neither parent matches"], ["unclear", "The lab couldn’t tell"]] as const;
export type DnaResult = (typeof RESULTS)[number][0];
export type DnaOrder = { id: string; animal_id: string; lab_key: string; price_cents: number; status: "quoted" | "ordered" | "papers_ready"; sire: string | null; dam: string | null;
  lab_number: string | null; note: string | null; sent_on: string | null; result: DnaResult | null; result_on: string | null; stopped_at: string | null; created_at: string };
export type DnaPrice = { lab_key: string; lab_label: string; price_cents: number; status: "active" | "retired" };
export type Stage = "asked" | "arranged" | "mailed" | "result" | "stopped";

export const STAGE_WORDS: Record<Stage, string> = { asked: "Asked for", arranged: "Ready for the sample", mailed: "At the lab", result: "Result in", stopped: "Stopped" };
export function stageOf(o: Pick<DnaOrder, "status" | "sent_on" | "result" | "stopped_at">): Stage {
  if (o.stopped_at) return "stopped";
  if (o.result) return "result";
  if (o.status === "quoted") return "asked";
  return o.sent_on ? "mailed" : "arranged";
}
export const isOpenOrder = (o: Pick<DnaOrder, "status" | "sent_on" | "result" | "stopped_at">) => !["result", "stopped"].includes(stageOf(o));
export const resultWords = (r: DnaResult) => RESULTS.find(([k]) => k === r)?.[1] ?? "";
export const isResult = (v: string): v is DnaResult => RESULTS.some(([k]) => k === v);
export const dollars = (cents: number) => (cents / DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** "45", "$45.50" or "1,200" as cents, or null. */
export function centsOf(typed: string): number | null {
  const clean = typed.replace(/[$,\s]/g, "");
  return /^\d{1,6}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * DOLLAR) : null;
}
/** The name a lab is kept under, made from what an admin typed. */
export const labKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, FIELD.name / 2);
