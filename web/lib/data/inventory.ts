import "server-only";
import { addCount, costPerMonth, daysLeft, effectiveUse, expiryState, packNotes, receive, unpackNotes, useFromFeedPlans, stockForDrug, stockTake, useFromCounts, type Count, type ExpiryState } from "@/lib/inventory-math";
import { todayIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import type { Stock } from "@/lib/barn-shared";
import { livesHere, type BarnScope } from "@/lib/barn-scope";
import { barnHomes } from "./barn-scope";
import { workBarn } from "./work-barn";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

// Feed, hay, supply and medicine stock. Table: horsegpt.inventory_items (kind, name, unit, on_hand, use_per_day, reorder_days,
// last_counted_at, notes <= 500). There is no spare column, so price, lot, expiry, pack size, store and the last counts live at the
// end of the notes box (lib/inventory-math.ts packNotes / unpackNotes). "Use per day" can also come from the feed plans:
// feed_items (product, amount, unit) of every feed_plans row, summed per day.
//   A delivery with a price can also be saved as an expense (expenses.kind feed / supplements / bedding / vet / other).

export type Item = {
  id: string; name: string; kind: string; unit: string | null; onHand: number; reorderDays: number; notes: string | null;
  manualUse: number | null; feedUse: number | null; feedLines: number; feedSkipped: number; useFeed: boolean; perDay: number | null; daysLeft: number | null;
  price: number | null; lot: string | null; exp: string | null; pack: number | null; vendor: string | null; counts: Count[];
  lastCountedAt: string | null; monthCost: number | null; expiry: ExpiryState; countUse: number | null; reorderAt: number | null;
};
type Row = { id: string; name: string; kind: string; unit: string | null; on_hand: number | string; use_per_day: number | string | null; reorder_days: number; last_counted_at: string | null; notes: string | null; reorder_at: number | string | null; barn_id: string | null };
const COLS = "id,name,kind,unit,on_hand,use_per_day,reorder_days,last_counted_at,notes,reorder_at,barn_id";
const n = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

type PlanUse = { animalId: string | null; items: { product: string; amount: number | null; unit: string | null }[] };
/** What each feed plan uses. Whose plan it is only matters to a person with two or more barns, so only then is it asked. */
async function feedPlans(whose: boolean): Promise<PlanUse[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ plan_id: string; product: string; amount: number | string | null; unit: string | null }>(
    sb.from("feed_items").select("plan_id,product,amount,unit").limit(5000));
  const by = new Map<string, { product: string; amount: number | null; unit: string | null }[]>();
  for (const i of r.rows) by.set(i.plan_id, [...(by.get(i.plan_id) ?? []), { product: i.product, amount: n(i.amount), unit: i.unit }]);
  const plans = whose ? await loadRows<{ id: string; animal_id: string }>(sb.from("feed_plans").select("id,animal_id").limit(5000)) : { rows: [] };
  const animalOf = new Map(plans.rows.map((p) => [p.id, p.animal_id]));
  return [...by].map(([plan, items]) => ({ animalId: animalOf.get(plan) ?? null, items }));
}

/** Everything in stock; with a scope, only what belongs to that barn. How fast it goes counts only the horses at the item's own barn. */
export async function listInventory(scope: BarnScope | null = null): Promise<Loaded<Item>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const homes = await barnHomes();
  const [r, plans, tz] = await Promise.all([loadRows<Row>(sb.from("inventory_items").select(COLS).order("name").limit(1000)), feedPlans(homes !== null), getTz()]);
  const today = todayIn(tz);
  return { state: r.state, rows: r.rows.filter((x) => !scope || scope.ours(x.barn_id)).map((x) => {
    const { text, extras } = unpackNotes(x.notes);
    const onHand = Number(x.on_hand);
    const feed = useFromFeedPlans({ name: x.name, unit: x.unit }, homes ? plans.filter((p) => !p.animalId || livesHere(homes, x.barn_id, p.animalId)) : plans);
    const manual = n(x.use_per_day);
    const perDay = effectiveUse(manual, feed.lines ? feed.perDay : null, !!extras.feed);
    return { id: x.id, name: x.name, kind: x.kind, unit: x.unit, onHand, reorderDays: x.reorder_days, notes: text, manualUse: manual, feedUse: feed.lines ? feed.perDay : null,
      feedLines: feed.lines, feedSkipped: feed.skipped, useFeed: !!extras.feed, perDay, daysLeft: daysLeft(onHand, perDay),
      price: extras.price ?? null, lot: extras.lot ?? null, exp: extras.exp ?? null, pack: extras.pack ?? null, vendor: extras.vendor ?? null, counts: extras.counts ?? [],
      lastCountedAt: x.last_counted_at, monthCost: costPerMonth(extras.price ?? null, perDay), expiry: expiryState(extras.exp, today), countUse: useFromCounts(extras.counts ?? []), reorderAt: n(x.reorder_at) };
  }) };
}

/** The older shape the barn page and Today card read (days left now counts the feed plans too). */
export async function listStockCompat(scope: BarnScope | null = null): Promise<Loaded<Stock>> {
  const r = await listInventory(scope);
  return { state: r.state, rows: r.rows.map((i) => ({ id: i.id, name: i.name, kind: i.kind, unit: i.unit, onHand: i.onHand, usePerDay: i.perDay, reorderDays: i.reorderDays, daysLeft: i.daysLeft, notes: i.notes, reorderAt: i.reorderAt })) };
}

export type ItemIn = {
  name: string; kind: string; unit: string | null; onHand: number; manualUse: number | null; reorderDays: number; notes: string | null;
  price: number | null; lot: string | null; exp: string | null; pack: number | null; vendor: string | null; useFeed: boolean;
};

async function currentCounts(id: string): Promise<{ counts: Count[]; found: boolean }> {
  const { sb } = await db();
  const { data } = await sb.from("inventory_items").select("notes").eq("id", id).maybeSingle();
  if (!data) return { counts: [], found: false };
  return { counts: unpackNotes((data as { notes: string | null }).notes).extras.counts ?? [], found: true };
}

export async function saveItem(id: string | null, v: ItemIn): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const today = todayIn(await getTz());
  let counts: Count[] = [];
  if (id) counts = (await currentCounts(id)).counts;
  const before = id ? await sb.from("inventory_items").select("on_hand").eq("id", id).maybeSingle() : null;
  const was = before?.data ? Number((before.data as { on_hand: number | string }).on_hand) : null;
  if (was == null || was !== v.onHand) counts = addCount(counts, today, v.onHand); // a new number typed in is a count
  const packed = packNotes(v.notes, { price: v.price ?? undefined, lot: v.lot ?? undefined, exp: v.exp ?? undefined, pack: v.pack ?? undefined, vendor: v.vendor ?? undefined, feed: v.useFeed, counts });
  if (!packed.ok) return { ok: false, error: packed.error };
  const at = new Date().toISOString();
  const body = { name: v.name, kind: v.kind, unit: v.unit, on_hand: v.onHand, use_per_day: v.manualUse, reorder_days: v.reorderDays, notes: packed.notes };
  if (id) {
    const { data, error } = await sb.from("inventory_items").update({ ...body, last_counted_at: at, updated_at: at }).eq("id", id).select("id");
    if (error) return savedError(error, "saveItem");
    if (!data?.length) return { ok: false, error: "That item isn't on your list any more." };
    await syncExpiry(id, v.name, v.kind, v.exp);
    return { ok: true, id };
  }
  const barn = (await workBarn())?.id ?? null;
  const { data, error } = await sb.from("inventory_items").insert({ ...body, barn_id: barn }).select("id").single();
  if (error || !data) return savedError(error, "saveItem");
  const newId = (data as { id: string }).id;
  await syncExpiry(newId, v.name, v.kind, v.exp);
  return { ok: true, id: newId };
}

/** A medicine's expiry date goes on the calendar (one open item per stock item) with an app reminder 30 days and 7 days before, so it reaches Due soon and the phone calendar. */
async function syncExpiry(itemId: string, name: string, kind: string, exp: string | null) {
  const { sb } = await db();
  const have = await sb.from("calendar_events").select("id").eq("source_table", "inventory_items").eq("source_id", itemId).eq("status", "open");
  if (have.error) return;
  const ids = ((have.data ?? []) as { id: string }[]).map((x) => x.id);
  if (kind !== "medicine" || !exp) { if (ids.length) await sb.from("calendar_events").delete().in("id", ids); return; }
  const tz = await getTz();
  const startsAt = zonedToUtc(exp, null, tz);
  const title = `${name} expires`.slice(0, 200);
  if (ids.length) { await sb.from("calendar_events").update({ starts_at: startsAt, title, tz }).eq("id", ids[0]); return; }
  const barn = (await workBarn())?.id ?? null;
  const ins = await sb.from("calendar_events").insert({ barn_id: barn, animal_id: null, area_code: "health", kind: "expires", title, starts_at: startsAt, all_day: true, tz,
    source_table: "inventory_items", source_id: itemId, visibility: "shared" }).select("id").single();
  if (!ins.error) await sb.rpc("calendar_set_reminders", { p_event: (ins.data as { id: string }).id, p_minutes: [43200, 10080], p_channel: "app" });
}

export async function deleteItem(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("inventory_items").delete().eq("id", id);
  if (error) return savedError(error, "deleteItem");
  await sb.from("calendar_events").delete().eq("source_table", "inventory_items").eq("source_id", id);
  return { ok: true, id };
}

const EXPENSE_KIND: Record<string, string> = { hay: "feed", grain: "feed", supplement: "supplements", bedding: "bedding", medicine: "vet", fly_control: "other", other: "other" };

/** A delivery came: add it to stock, remember the price and lot, and (when asked) record the bill as an expense. */
export async function receiveDelivery(id: string, d: { qty: number; price: number | null; total: number | null; lot: string | null; exp: string | null; vendor: string | null; asExpense: boolean }): Promise<Saved<{ onHand: number; expense: boolean }>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("inventory_items").select(COLS).eq("id", id).maybeSingle();
  if (error) return savedError(error, "receiveDelivery");
  if (!data) return { ok: false, error: "That item isn't on your list any more." };
  const row = data as Row;
  const { text, extras } = unpackNotes(row.notes);
  const today = todayIn(await getTz());
  const onHand = receive(Number(row.on_hand), d.qty);
  const price = d.price ?? (d.total != null && d.qty > 0 ? Math.round((d.total / d.qty) * 10000) / 10000 : extras.price ?? null);
  const packed = packNotes(text, { ...extras, price: price ?? undefined, lot: d.lot ?? extras.lot, exp: d.exp ?? extras.exp, vendor: d.vendor ?? extras.vendor, counts: addCount(extras.counts ?? [], today, onHand) });
  if (!packed.ok) return { ok: false, error: packed.error };
  const at = new Date().toISOString();
  const up = await sb.from("inventory_items").update({ on_hand: onHand, notes: packed.notes, last_counted_at: at, updated_at: at }).eq("id", id).select("id");
  if (up.error) return savedError(up.error, "receiveDelivery");
  if (d.exp) await syncExpiry(id, row.name, row.kind, d.exp);
  let expense = false;
  const cost = d.total ?? (price != null ? price * d.qty : null);
  if (d.asExpense && cost != null && cost > 0) {
    const e = await sb.from("expenses").insert({ kind: EXPENSE_KIND[row.kind] ?? "other", amount_cents: Math.round(cost * 100), spent_on: today, vendor: d.vendor ?? extras.vendor ?? null,
      notes: `Delivery: ${d.qty}${row.unit ? ` ${row.unit}` : ""} ${row.name}`.slice(0, 1000) });
    if (e.error) console.error("[inventory] delivery expense:", e.error.message); else expense = true;
  }
  return { ok: true, id: { onHand, expense } };
}

/** A recount: set what is on hand and keep it in the count history. */
export async function recount(id: string, qty: number): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data } = await sb.from("inventory_items").select(COLS).eq("id", id).maybeSingle();
  if (!data) return { ok: false, error: "That item isn't on your list any more." };
  const row = data as Row;
  const { text, extras } = unpackNotes(row.notes);
  const today = todayIn(await getTz());
  const packed = packNotes(text, { ...extras, counts: addCount(extras.counts ?? [], today, qty) });
  if (!packed.ok) return { ok: false, error: packed.error };
  const at = new Date().toISOString();
  const { error } = await sb.from("inventory_items").update({ on_hand: qty, notes: packed.notes, last_counted_at: at, updated_at: at }).eq("id", id);
  return error ? savedError(error, "recount") : { ok: true, id };
}

/** A medicine dose was given: take it out of the matching stock item. Returns plain words (or null when no item matches). */
export async function takeDoseFromStock(drug: string, dose: { amount: number | null; unit: string | null }): Promise<{ words: string; changed: boolean } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const r = await loadRows<Row>(sb.from("inventory_items").select(COLS).limit(1000));
  const match = stockForDrug(drug, r.rows.map((x) => ({ ...x })));
  if (!match) return null;
  const t = stockTake(dose, { name: match.name, unit: match.unit });
  if (!t.ok) return { words: t.words, changed: false };
  const left = Math.max(0, Math.round((Number(match.on_hand) - t.take) * 1000) / 1000);
  const { error } = await sb.from("inventory_items").update({ on_hand: left, updated_at: new Date().toISOString() }).eq("id", match.id);
  if (error) return { words: "Couldn't update stock. The dose is still saved.", changed: false };
  return { words: `${t.words}. ${left} left.`, changed: true };
}
