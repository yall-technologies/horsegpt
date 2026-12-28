// The rows this app reads, as the database gives them. Dates are YYYY-MM-DD; money is whole cents.
export type Animal = {
  id: string; owner_id: string; barn_id: string | null; tag: string; name: string | null; official_id: string | null; kind: string; kind_other: string | null; use_for: string | null; use_other: string | null;
  sex: string | null; sex_other: string | null; breed: string | null; born_on: string | null; color: string | null; weight_lb: number | null; notes: string | null; max_runs_per_day: number;
  status: string; status_label: string | null; status_on: string | null; status_note: string | null; for_sale: boolean; sire_id: string | null; dam_id: string | null; sire_name: string | null; dam_name: string | null;
  brand_id: string | null; bought_on: string | null; bought_from: string | null; created_at: string;
};
export type Herd = { id: string; owner_id: string; barn_id: string | null; name: string; used_for: string | null; place: string | null; head_only: number | null; target_weight_lb: number | null; notes: string | null; archived_at: string | null };
export type Member = { herd_id: string; stock_id: string };
export type Move = { id: string; herd_id: string; from_place: string | null; to_place: string; head: number; moved_on: string };
export type Use = { id: string; stock_id: string; used_on: string; runs: number; what: string | null; notes: string | null; event_id: string | null; event_name: string | null; herd_id: string | null };
export type Note = { id: string; stock_id: string; noted_on: string; note: string };
export type Care = { id: string; stock_id: string; kind: string; product: string | null; dose: string | null; lot_number: string | null; given_by: string | null; given_on: string; next_due_on: string | null; hold_until: string | null; notes: string | null; closed_at: string | null };
export type Due = { id: string; stock_id: string; tag: string; kind: string; product: string | null; next_due_on: string };
export type CareStep = { kind: string; product?: string; dose?: string; nextDays?: number; holdDays?: number };
export type CareList = { id: string; name: string; steps: CareStep[] };
export type Weight = { id: string; stock_id: string; weighed_on: string; weight_lb: number; body_score: number | null };
export type Breeding = { id: string; stock_id: string; step: "bred" | "check" | "birth" | "loss"; on_date: string; sire_id: string | null; sire_name: string | null; carrying: boolean | null; due_on: string | null; ease: string | null; calf_id: string | null; notes: string | null };
export type HeadCheck = { id: string; herd_id: string; checked_on: string; seen: string[]; missing: string[]; problems: string[]; notes: string | null };
export type Cost = { id: string; stock_id: string; money_in: boolean; kind: string; cents: number; on_date: string; notes: string | null; expense_id: string | null; listing_id: string | null };
export type Job = {
  id: string; owner_id: string; barn_id: string | null; event_id: string | null; name: string; place: string | null; starts_on: string; ends_on: string; used_for: string | null; head_wanted: number | null;
  contact: string | null; notes: string | null; status: "planned" | "confirmed" | "out" | "back" | "cancelled";
};
export type JobAnimal = { job_id: string; stock_id: string; loaded_at: string | null; back_at: string | null };
export type JobBill = { job_id: string; per_head_cents: number | null; per_run_cents: number | null; flat_cents: number | null; paid_on: string | null };
export type Ad = { listing_id: string; stock_id: string; title: string; status: string };
/** A barn the member may keep stock at, and what they may do there. */
export type StockBarn = { id: string; name: string; mine: boolean; edit: boolean; money: boolean; health: boolean };
export type ListKey = "kind" | "use" | "status" | "sex" | "care" | "cost";
export type OwnWord = { id: string; list: ListKey; word: string; acts_as: string | null };
