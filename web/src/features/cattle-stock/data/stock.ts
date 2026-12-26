import "server-only";
import { cache } from "react";
import type { Loaded } from "@core/data/db";
import { READ } from "../config/limits";
import { isUuid } from "../domain/form";
import type { Ad, Animal, Breeding, Care, CareList, Cost, Due, HeadCheck, Herd, Member, Move, Note, Use, Weight } from "../domain/types";
import { readRows } from "./call";

// Reads for cattle and stock. The access rules in the database decide what comes back: the member's own, and what is kept at a barn whose team they are on.
const ANIMAL = "id,owner_id,barn_id,tag,name,official_id,kind,kind_other,use_for,use_other,sex,sex_other,breed,born_on,color,weight_lb,notes,max_runs_per_day,status,status_label,status_on,status_note,for_sale,sire_id,dam_id,sire_name,dam_name,brand_id,bought_on,bought_from,created_at";
const HERD = "id,owner_id,barn_id,name,used_for,place,head_only,target_weight_lb,notes,archived_at";
const USE = "id,stock_id,used_on,runs,what,notes,event_id,event_name,herd_id";
const CARE = "id,stock_id,kind,product,dose,lot_number,given_by,given_on,next_due_on,hold_until,notes,closed_at";
const WEIGHT = "id,stock_id,weighed_on,weight_lb,body_score";
const BREEDING = "id,stock_id,step,on_date,sire_id,sire_name,carrying,due_on,ease,calf_id,notes";
const COST = "id,stock_id,money_in,kind,cents,on_date,notes,expense_id,listing_id";

/** Read once for a page, however many parts of it ask. */
export const allAnimals = cache(() => readRows<Animal>("stock_animals", (sb, a, b) => sb.from("stock_animals").select(ANIMAL).order("tag").order("id").range(a, b)));
export const useSince = (from: string) => readRows<Use>("stock_use_log", (sb, a, b) => sb.from("stock_use_log").select(USE).gte("used_on", from).order("used_on", { ascending: false }).order("id").range(a, b));
export const allHerds = () => readRows<Herd>("stock_herds", (sb, a, b) => sb.from("stock_herds").select(HERD).order("name").order("id").range(a, b));
export const herdMembers = () => readRows<Member>("stock_herd_animals", (sb, a, b) => sb.from("stock_herd_animals").select("herd_id,stock_id").order("id").range(a, b));
export const herdMoves = (herd: string) => readRows<Move>("stock_moves", (sb, a, b) => sb.from("stock_moves").select("id,herd_id,from_place,to_place,head,moved_on").eq("herd_id", herd).order("moved_on", { ascending: false }).order("created_at", { ascending: false }).range(a, b), READ.lines);
export const herdChecks = (herd: string) => readRows<HeadCheck>("stock_checks", (sb, a, b) => sb.from("stock_checks").select("id,herd_id,checked_on,seen,missing,problems,notes").eq("herd_id", herd).order("checked_on", { ascending: false }).order("created_at", { ascending: false }).range(a, b), READ.lines);
export const dueCare = (days: number) => readRows<Due>("stock_care_due", (sb) => sb.rpc("stock_care_due", { p_days: days }), READ.page);
/** Animals whose medicine is not out yet. */
export const onHold = (today: string) => readRows<Pick<Care, "stock_id" | "hold_until">>("stock_care", (sb, a, b) => sb.from("stock_care").select("stock_id,hold_until").gte("hold_until", today).order("id").range(a, b));
export const careLists = () => readRows<CareList>("stock_care_lists", (sb, a, b) => sb.from("stock_care_lists").select("id,name,steps").order("name").range(a, b));
export const allBreeding = () => readRows<Breeding>("stock_breeding", (sb, a, b) => sb.from("stock_breeding").select(BREEDING).order("on_date").order("id").range(a, b));
export const allWeights = () => readRows<Weight>("stock_weights", (sb, a, b) => sb.from("stock_weights").select(WEIGHT).order("weighed_on").order("id").range(a, b));
export const allCosts = () => readRows<Cost>("stock_costs", (sb, a, b) => sb.from("stock_costs").select(COST).order("on_date", { ascending: false }).order("id").range(a, b));

export type AnimalFile = { animal: Animal | null; failed: boolean; use: Use[]; notes: Note[]; care: Care[]; weights: Weight[]; breeding: Breeding[]; costs: Cost[]; ads: Ad[]; herdIds: string[]; young: Animal[]; partFailed: boolean };
type AdRow = { listing_id: string; stock_id: string; listings: { title: string; status: string } | null };
/** One animal with everything written down about it. */
export async function animalFile(stock: string): Promise<AnimalFile> {
  const none = { use: [], notes: [], care: [], weights: [], breeding: [], costs: [], ads: [], herdIds: [], young: [], partFailed: false };
  if (!isUuid(stock)) return { animal: null, failed: false, ...none };
  const found = await readRows<Animal>("stock_animals", (sb, a, b) => sb.from("stock_animals").select(ANIMAL).eq("id", stock).range(a, b), 1);
  const animal = found.rows[0] ?? null;
  if (!animal) return { animal, failed: found.failed, ...none };
  const of = <T>(table: string, cols: string, day: string) => readRows<T>(table, (sb, a, b) => sb.from(table).select(cols).eq("stock_id", stock).order(day, { ascending: false }).order("id").range(a, b));
  const parts = await Promise.all([
    of<Use>("stock_use_log", USE, "used_on"), of<Note>("stock_health_notes", "id,stock_id,noted_on,note", "noted_on"), of<Care>("stock_care", CARE, "given_on"), of<Weight>("stock_weights", WEIGHT, "weighed_on"),
    of<Breeding>("stock_breeding", BREEDING, "on_date"), of<Cost>("stock_costs", COST, "on_date"), of<AdRow>("stock_ads", "listing_id,stock_id,listings(title,status)", "created_at"), of<Member>("stock_herd_animals", "herd_id,stock_id", "added_at"),
    readRows<Animal>("stock_animals", (sb, a, b) => sb.from("stock_animals").select(ANIMAL).or(`sire_id.eq.${stock},dam_id.eq.${stock}`).order("born_on", { ascending: false }).order("id").range(a, b)),
  ] as const);
  const [use, notes, care, weights, breeding, costs, ads, herds, young] = parts;
  return {
    animal, failed: false, use: use.rows, notes: notes.rows, care: care.rows, weights: weights.rows, breeding: breeding.rows, costs: costs.rows, herdIds: herds.rows.map((h) => h.herd_id), young: young.rows,
    ads: ads.rows.flatMap((r) => (r.listings ? [{ listing_id: r.listing_id, stock_id: r.stock_id, ...r.listings }] : [])), partFailed: (parts as readonly Loaded<unknown>[]).some((p) => p.failed),
  };
}
export async function oneHerd(herd: string): Promise<{ herd: Herd | null; failed: boolean }> {
  if (!isUuid(herd)) return { herd: null, failed: false };
  const r = await readRows<Herd>("stock_herds", (sb, a, b) => sb.from("stock_herds").select(HERD).eq("id", herd).range(a, b), 1);
  return { herd: r.rows[0] ?? null, failed: r.failed };
}
