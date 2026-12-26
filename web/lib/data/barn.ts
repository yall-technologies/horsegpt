import "server-only";
import { cache } from "react";
import { itemKeys, isLow, type Assignment, type BoardRow, type CheckItem, type Checklist, type FeedItem, type FeedPlan, type Place, type Progress, type Stock, type Tack, type Turnout } from "@/lib/barn-shared";
import { withFeedMore } from "./feed-more";
import { workBarn } from "./work-barn";
import { db, savedError, type Saved } from "@core/data/db";
import { listStockCompat } from "./inventory";
import type { BarnScope } from "@/lib/barn-scope";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

import { need } from "../../src/core/data/need.ts";
// Barn care (group b). Backend: 20261216130000_horsegpt_barn_care.sql (schema horsegpt).
//   checklists (name, time_of_day, days, items [{key,label}], active, barn_id null = mine) + checklist_ticks (unique per item per day);
//     rpc checklist_tick(p_checklist, p_item_key, p_date), checklist_all_done(p_checklist, p_date), checklist_progress(p_barn, p_date)
//   barn_places (barn_id, kind, name, capacity, notes), place_assignments (place_id, barn_id, animal_id, starts_on, ends_on),
//     turnout_groups (barn_id, name, place_id, days smallint[], out_at, in_at, animal_ids uuid[], notes). Barn only: needs a farm page.
//   feed_plans (animal_id, feeding_time) + feed_items (plan_id, kind, product, amount, unit, soaked) + feed_ticks (plan_id, on_date);
//     rpc feed_board(p_barn, p_date), feed_tick(p_plan, p_date, p_ate_all, p_note)
//   inventory_items (kind, name, unit, on_hand, use_per_day, reorder_days, days_left generated); rpc inventory_low(p_barn)
//   equipment (kind, name, serial, details jsonb, animal_id, notes); fit notes live in details {brand,size,fit,fit_on}.
// Reads return { rows, state }: "missing" when the table isn't there yet (screens say "not switched on yet").

const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? null : String(v));
const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export const barnOf = cache(async () => (await workBarn())?.id ?? null);

async function write(call: PromiseLike<{ data?: unknown; error: { code?: string; message?: string } | null }>, where: string): Promise<Saved> {
  const { sb, userId } = await db();
  void sb;
  if (!userId) return SIGN_IN;
  const { data, error } = await call;
  if (error) return savedError(error, where);
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true, id: String((row as { id?: string } | null)?.id ?? "") };
}

// ---------------------------------------------------------------- checklists
type CLRow = { id: string; name: string; time_of_day: string | null; items: CheckItem[] | null; active: boolean; barn_id: string | null };
const toList = (r: CLRow): Checklist => ({ id: r.id, name: r.name, timeOfDay: r.time_of_day, items: Array.isArray(r.items) ? r.items : [], active: r.active, barnId: r.barn_id });

export async function listChecklists(): Promise<Loaded<Checklist>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<CLRow>(sb.from("checklists").select("id,name,time_of_day,items,active,barn_id").order("created_at").limit(100));
  return { rows: r.rows.map(toList), state: r.state };
}
/** "checklist_id:item_key" of every item ticked on a day. */
export async function tickedOn(date: string): Promise<Set<string>> {
  const { sb, userId } = await db();
  if (!userId) return new Set();
  const r = await loadRows<{ checklist_id: string; item_key: string }>(sb.from("checklist_ticks").select("checklist_id,item_key").eq("on_date", date).limit(5000));
  return new Set(r.rows.map((t) => `${t.checklist_id}:${t.item_key}`));
}
export async function checklistProgress(date: string): Promise<Loaded<Progress>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ checklist_id: string; name: string; time_of_day: string | null; done: number; total: number; something_different: boolean }>(
    sb.rpc("checklist_progress", { p_barn: null, p_date: date }));
  return { rows: r.rows.map((p) => ({ id: p.checklist_id, name: p.name, timeOfDay: p.time_of_day, done: p.done, total: p.total, different: p.something_different })), state: r.state };
}
export async function saveChecklist(id: string | null, v: { name: string; timeOfDay: string | null; labels: string[] }): Promise<Saved> {
  const { sb } = await db();
  const items = itemKeys(v.labels);
  if (id) return write(sb.from("checklists").update({ name: v.name, time_of_day: v.timeOfDay, items, updated_at: new Date().toISOString() }).eq("id", id).select("id"), "saveChecklist");
  const barn = await barnOf();
  return write(sb.from("checklists").insert({ name: v.name, time_of_day: v.timeOfDay, items, barn_id: barn }).select("id").single(), "saveChecklist");
}
export async function deleteRow(table: "checklists" | "barn_places" | "place_assignments" | "turnout_groups" | "feed_plans" | "feed_items" | "inventory_items" | "equipment", id: string): Promise<Saved> {
  const { sb } = await db();
  return write(sb.from(table).delete().eq("id", id).select("id"), `delete ${table}`);
}
export async function tick(checklist: string, key: string, date: string, on: boolean, different = false): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (on) {
    const { error } = await sb.rpc("checklist_tick", { p_checklist: checklist, p_item_key: key, p_date: date, p_something_different: different });
    return error ? savedError(error, "tick") : { ok: true, id: key };
  }
  const { error } = await sb.from("checklist_ticks").delete().eq("checklist_id", checklist).eq("item_key", key).eq("on_date", date);
  return error ? savedError(error, "untick") : { ok: true, id: key };
}
export async function allDone(checklist: string, date: string, note: string | null, different: boolean): Promise<Saved<number>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("checklist_all_done", { p_checklist: checklist, p_date: date, p_note: note, p_something_different: different });
  return error ? savedError(error, "allDone") : { ok: true, id: Number(data ?? 0) };
}

// ---------------------------------------------------------------- places, moves, turnout
export async function listPlaces(barn: string): Promise<Loaded<Place>> {
  const { sb } = await db();
  const r = await loadRows<{ id: string; name: string; kind: string; capacity: number | null; notes: string | null }>(
    sb.from("barn_places").select("id,name,kind,capacity,notes").eq("barn_id", barn).order("name").limit(500));
  return { rows: r.rows.map((p) => ({ id: p.id, name: p.name, kind: p.kind, capacity: p.capacity, notes: p.notes })), state: r.state };
}
export async function listAssignments(barn: string): Promise<Loaded<Assignment>> {
  const { sb } = await db();
  const r = await loadRows<{ id: string; place_id: string; animal_id: string; starts_on: string; ends_on: string | null }>(
    sb.from("place_assignments").select("id,place_id,animal_id,starts_on,ends_on").eq("barn_id", barn).order("starts_on", { ascending: false }).limit(3000));
  return { rows: r.rows.map((a) => ({ id: a.id, placeId: a.place_id, animalId: a.animal_id, startsOn: a.starts_on, endsOn: a.ends_on })), state: r.state };
}
export async function listTurnout(barn: string): Promise<Loaded<Turnout>> {
  const { sb } = await db();
  const r = await loadRows<{ id: string; name: string; place_id: string | null; days: number[]; out_at: string | null; in_at: string | null; animal_ids: string[]; notes: string | null }>(
    sb.from("turnout_groups").select("id,name,place_id,days,out_at,in_at,animal_ids,notes").eq("barn_id", barn).order("out_at").limit(200));
  return { rows: r.rows.map((t) => ({ id: t.id, name: t.name, placeId: t.place_id, days: t.days ?? [], outAt: t.out_at?.slice(0, 5) ?? null, inAt: t.in_at?.slice(0, 5) ?? null, animalIds: t.animal_ids ?? [], notes: t.notes })), state: r.state };
}
export async function savePlace(barn: string, id: string | null, v: { name: string; kind: string; capacity: number | null; notes: string | null }): Promise<Saved> {
  const { sb } = await db();
  return id ? write(sb.from("barn_places").update({ name: v.name, kind: v.kind, capacity: v.capacity, notes: v.notes }).eq("id", id).select("id"), "savePlace")
    : write(sb.from("barn_places").insert({ barn_id: barn, name: v.name, kind: v.kind, capacity: v.capacity, notes: v.notes }).select("id").single(), "savePlace");
}
/** Put a horse in a place from a day on: the open stay ends the day before, the new one starts. placeId null just ends the stay. */
export async function moveHorse(barn: string, animalId: string, placeId: string | null, on: string, ownerCanAdd = true): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const open = await sb.from("place_assignments").select("id,place_id,starts_on").eq("barn_id", barn).eq("animal_id", animalId).is("ends_on", null);
  if (open.error) return savedError(open.error, "moveHorse read");
  const stays = (open.data ?? []) as { id: string; place_id: string; starts_on: string }[];
  if (placeId && stays.some((s) => s.place_id === placeId)) return { ok: true, id: need(stays[0], "stays[0]").id };
  const insert = async () => placeId ? sb.from("place_assignments").insert({ place_id: placeId, barn_id: barn, animal_id: animalId, starts_on: on }).select("id").single() : null;
  let ins = await insert();
  if (ins?.error && /HG_NOT_AT_BARN/.test(ins.error.message ?? "") && ownerCanAdd) {
    const add = await sb.from("barn_horses").insert({ barn_id: barn, animal_id: animalId });
    if (!add.error) ins = await insert();
  }
  if (ins?.error) return { ok: false, error: /HG_NOT_AT_BARN/.test(ins.error.message ?? "") ? "Add this horse to your barn first. Only the horse's owner can do that." : savedError(ins.error, "moveHorse insert").error };
  for (const s of stays) {
    const end = s.starts_on > on ? s.starts_on : on;
    const up = await sb.from("place_assignments").update({ ends_on: end }).eq("id", s.id);
    if (up.error) return savedError(up.error, "moveHorse end");
  }
  return { ok: true, id: String((ins?.data as { id?: string } | null)?.id ?? "") };
}
export async function saveTurnout(barn: string, id: string | null, v: { name: string; placeId: string | null; days: number[]; outAt: string | null; inAt: string | null; animalIds: string[]; notes: string | null }): Promise<Saved> {
  const { sb } = await db();
  return id ? write(sb.from("turnout_groups").update({ name: v.name, place_id: v.placeId, days: v.days, out_at: v.outAt, in_at: v.inAt, animal_ids: v.animalIds, notes: v.notes }).eq("id", id).select("id"), "saveTurnout")
    : write(sb.from("turnout_groups").insert({ barn_id: barn, name: v.name, place_id: v.placeId, days: v.days, out_at: v.outAt, in_at: v.inAt, animal_ids: v.animalIds, notes: v.notes }).select("id").single(), "saveTurnout");
}

// ---------------------------------------------------------------- feed
/** Every feeding of the day; with a scope, only the horses on that barn's screens. */
export async function feedBoard(date: string, scope: BarnScope | null = null): Promise<Loaded<BoardRow>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  type R = { animal_id: string; name: string; feeding_time: string; plan_id: string; items: { kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean }[] | null; ticked: boolean; ate_all: boolean | null; note: string | null };
  const r = await loadRows<R>(sb.rpc("feed_board", { p_barn: null, p_date: date }));
  return { rows: await withFeedMore(r.rows.filter((b) => !scope || scope.here(b.animal_id)).map((b) => ({ animalId: b.animal_id, name: b.name, time: b.feeding_time, planId: b.plan_id, items: (b.items ?? []).map((i) => ({ ...i, amount: num(i.amount) })), ticked: b.ticked, ateAll: b.ate_all, note: b.note }))), state: r.state };
}
export async function feedTick(plan: string, date: string, on: boolean, ateAll: boolean | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (on) {
    const { error } = await sb.rpc("feed_tick", { p_plan: plan, p_date: date, p_ate_all: ateAll });
    return error ? savedError(error, "feedTick") : { ok: true, id: plan };
  }
  const { error } = await sb.from("feed_ticks").delete().eq("plan_id", plan).eq("on_date", date);
  return error ? savedError(error, "feedUntick") : { ok: true, id: plan };
}
export async function listFeedPlans(): Promise<Loaded<FeedPlan>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const p = await loadRows<{ id: string; animal_id: string; feeding_time: string; notes: string | null }>(sb.from("feed_plans").select("id,animal_id,feeding_time,notes").limit(1000));
  if (p.state !== "ok" || !p.rows.length) return { rows: [], state: p.state };
  const i = await loadRows<{ id: string; plan_id: string; kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean; notes: string | null }>(
    sb.from("feed_items").select("id,plan_id,kind,product,amount,unit,soaked,notes").in("plan_id", p.rows.map((x) => x.id)).order("created_at").limit(5000));
  const items: FeedItem[] = i.rows.map((x) => ({ id: x.id, planId: x.plan_id, kind: x.kind, product: x.product, amount: num(x.amount), unit: x.unit, soaked: x.soaked, notes: x.notes }));
  return { rows: p.rows.map((x) => ({ id: x.id, animalId: x.animal_id, time: x.feeding_time, notes: x.notes, items: items.filter((it) => it.planId === x.id) })), state: i.state === "error" ? "error" : "ok" };
}
export async function ensurePlan(animalId: string, time: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const have = await sb.from("feed_plans").select("id").eq("animal_id", animalId).eq("feeding_time", time).limit(1);
  if (have.error) return savedError(have.error, "ensurePlan");
  if (have.data?.length) return { ok: true, id: String((have.data[0] as { id: string }).id) };
  return write(sb.from("feed_plans").insert({ animal_id: animalId, feeding_time: time }).select("id").single(), "ensurePlan");
}
export async function addFeedItem(plan: string, v: { kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean; nutrients?: Record<string, unknown> | null }): Promise<Saved> {
  const { sb } = await db();
  return write(sb.from("feed_items").insert({ plan_id: plan, kind: v.kind, product: v.product, amount: v.amount, unit: v.unit, soaked: v.soaked, nutrients: v.nutrients ?? null }).select("id").single(), "addFeedItem");
}

// ---------------------------------------------------------------- stock
type StockRow = { id: string; name: string; kind: string; unit: string | null; on_hand: number | string; use_per_day: number | string | null; reorder_days: number; days_left: number | string | null; notes: string | null };
const toStock = (r: StockRow): Stock => ({ id: r.id, name: r.name, kind: r.kind, unit: r.unit, onHand: Number(r.on_hand), usePerDay: num(r.use_per_day), reorderDays: r.reorder_days, daysLeft: num(r.days_left), notes: r.notes });
export async function listStock(scope: BarnScope | null = null): Promise<Loaded<Stock>> {
  return listStockCompat(scope); // days left counts the feed plans too (lib/data/inventory.ts)
}
export async function lowStock(scope: BarnScope | null = null): Promise<Loaded<Stock>> {
  const all = await listStock(scope);
  return { rows: all.rows.filter(isLow).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)), state: all.state };
}
export async function saveStock(id: string | null, v: { name: string; kind: string; unit: string | null; onHand: number; usePerDay: number | null; reorderDays: number; notes: string | null }): Promise<Saved> {
  const { sb } = await db();
  const at = new Date().toISOString();
  return id ? write(sb.from("inventory_items").update({ name: v.name, kind: v.kind, unit: v.unit, on_hand: v.onHand, use_per_day: v.usePerDay, reorder_days: v.reorderDays, notes: v.notes, last_counted_at: at, updated_at: at }).eq("id", id).select("id"), "saveStock")
    : write(sb.from("inventory_items").insert({ barn_id: await barnOf(), name: v.name, kind: v.kind, unit: v.unit, on_hand: v.onHand, use_per_day: v.usePerDay, reorder_days: v.reorderDays, notes: v.notes }).select("id").single(), "saveStock");
}

// ---------------------------------------------------------------- tack
type TackRow = { id: string; name: string; kind: string; serial: string | null; animal_id: string | null; details: Record<string, unknown> | null; notes: string | null };
const toTack = (r: TackRow): Tack => ({ id: r.id, name: r.name, kind: r.kind, serial: r.serial, animalId: r.animal_id, brand: str(r.details?.brand), size: str(r.details?.size), fit: str(r.details?.fit), fitOn: str(r.details?.fit_on), notes: r.notes });
export async function listTack(): Promise<Loaded<Tack>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<TackRow>(sb.from("equipment").select("id,name,kind,serial,animal_id,details,notes").in("kind", ["saddle", "bridle", "tack", "blanket", "other"]).order("name").limit(1000));
  return { rows: r.rows.map(toTack), state: r.state };
}
export async function saveTack(id: string | null, v: { name: string; kind: string; serial: string | null; animalId: string | null; brand: string | null; size: string | null; fit: string | null; fitOn: string | null; notes: string | null }): Promise<Saved> {
  const { sb } = await db();
  const fields = Object.fromEntries(Object.entries({ brand: v.brand, size: v.size, fit: v.fit, fit_on: v.fitOn }).filter(([, x]) => x));
  // Keep other keys already on the item (a blanket's fill grams, waterproof and size in inches live here too).
  let keep: Record<string, unknown> = {};
  if (id) { const cur = await sb.from("equipment").select("details").eq("id", id).maybeSingle(); keep = (cur.data?.details as Record<string, unknown> | null) ?? {}; }
  const { brand: _b, size: _s, fit: _f, fit_on: _o, ...other } = keep; void _b; void _s; void _f; void _o;
  const details = { ...other, ...fields };
  const at = new Date().toISOString();
  return id ? write(sb.from("equipment").update({ name: v.name, kind: v.kind, serial: v.serial, animal_id: v.animalId, details, notes: v.notes, updated_at: at }).eq("id", id).select("id"), "saveTack")
    : write(sb.from("equipment").insert({ barn_id: await barnOf(), name: v.name, kind: v.kind, serial: v.serial, animal_id: v.animalId, details, notes: v.notes }).select("id").single(), "saveTack");
}

export { isMissing, isUuid };
