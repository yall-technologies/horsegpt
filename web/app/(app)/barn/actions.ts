"use server";
import { revalidatePath } from "next/cache";
import { isYmd, todayIn } from "@/lib/care-dates";
import { FEED_KINDS, PLACE_KINDS, STOCK_KINDS, TACK_KINDS, TIMES } from "@/lib/barn-shared";
import { planItems, ration, WORK, type Work } from "@/lib/ration";
import { ANY_AMOUNT, WHY_WORDS, numberIn, numberProblem, readNumber } from "@/lib/read-number";
import { addFeedItem, allDone, barnOf, deleteRow, ensurePlan, feedTick, moveHorse, saveChecklist, savePlace, saveStock, saveTack, saveTurnout, tick } from "@/lib/data/barn";
import { getHorse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";

// Barn care actions. Each returns plain words the screen shows (and reads out).
export type ActionResult = { ok: boolean; message: string; id?: string };

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const numOrNull = (s: string) => (s === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const refresh = () => { for (const p of ["/barn", "/barn/checklists", "/barn/places", "/barn/feed", "/barn/stock", "/barn/tack", "/today"]) revalidatePath(p); };
const NEED_BARN: ActionResult = { ok: false, message: "Make a farm page first (Profiles), then this works for your barn." };
const bad = (message: string): ActionResult => ({ ok: false, message });
const done = (message: string, id?: string): ActionResult => { refresh(); return { ok: true, message, id }; };
const wrap = (fn: () => Promise<ActionResult>) => fn().catch(() => bad(OFFLINE));
const must = (r: { ok: boolean; error?: string }) => (r.ok ? null : bad((r as { error: string }).error));

// ---- checklists
export const saveChecklistAction = async (_: ActionResult | null, f: FormData) => wrap(async () => {
  const name = str(f, "name", 80);
  const tod = str(f, "time", 10);
  const labels = str(f, "items", 4000).split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 60);
  if (!name) return bad("Give the list a name, for example \"Morning rounds\".");
  if (!labels.length) return bad("Add at least one thing to check, one per line.");
  const id = str(f, "id", 40);
  const r = await saveChecklist(id || null, { name, timeOfDay: ["morning", "noon", "evening", "night", "any"].includes(tod) ? tod : null, labels });
  return must(r) ?? done(id ? `Saved changes to "${name}".` : `Added "${name}".`, r.ok ? r.id : undefined);
});
export const deleteChecklistAction = async (id: string) => wrap(async () => (!isUuid(id) ? bad("That list is gone.") : must(await deleteRow("checklists", id)) ?? done("List deleted.")));
export const tickAction = async (list: string, key: string, on: boolean, different = false) => wrap(async () => {
  if (!isUuid(list) || !/^[A-Za-z0-9_-]{1,40}$/.test(key)) return bad("That item is gone.");
  const today = todayIn(await getTz());
  const r = await tick(list, key, today, on, different);
  return must(r) ?? done(on ? "Ticked." : "Unticked.");
});
export const allDoneAction = async (list: string, different: boolean, note: string) => wrap(async () => {
  if (!isUuid(list)) return bad("That list is gone.");
  const r = await allDone(list, todayIn(await getTz()), note.trim().slice(0, 500) || null, different);
  return must(r) ?? done("All done. Nice work.");
});

// ---- places
export const savePlaceAction = async (_: ActionResult | null, f: FormData) => wrap(async () => {
  const barn = await barnOf();
  if (!barn) return NEED_BARN;
  const name = str(f, "name", 60), kind = str(f, "kind", 20);
  const cap = numOrNull(str(f, "capacity", 5));
  if (!name) return bad("Give the place a name, for example \"Stall 4\" or \"North pasture\".");
  if (!(PLACE_KINDS as readonly string[]).includes(kind)) return bad("Pick what kind of place it is.");
  if (cap != null && (!Number.isInteger(cap) || cap < 1 || cap > 500)) return bad("Room for how many: a whole number from 1 to 500, or leave it empty.");
  const id = str(f, "id", 40);
  const r = await savePlace(barn, id || null, { name, kind, capacity: cap, notes: str(f, "notes", 1000) || null });
  return must(r) ?? done(id ? `Saved changes to "${name}".` : `Added "${name}".`, r.ok ? r.id : undefined);
});
export const deletePlaceAction = async (id: string) => wrap(async () => (!isUuid(id) ? bad("That place is gone.") : must(await deleteRow("barn_places", id)) ?? done("Place deleted.")));
export const moveHorseAction = async (horse: string, place: string | null, on: string) => wrap(async () => {
  const barn = await barnOf();
  if (!barn) return NEED_BARN;
  const today = todayIn(await getTz());
  if (!isUuid(horse) || !(await getHorse(horse))) return bad("That horse isn't on your list.");
  if (place && !isUuid(place)) return bad("That place is gone.");
  if (!isYmd(on) || on > today) return bad("Pick today or a day that has passed.");
  const r = await moveHorse(barn, horse, place || null, on);
  return must(r) ?? done(place ? "Moved." : "Taken out of its place.");
});
export const saveTurnoutAction = async (_: ActionResult | null, f: FormData) => wrap(async () => {
  const barn = await barnOf();
  if (!barn) return NEED_BARN;
  const name = str(f, "name", 60);
  if (!name) return bad("Give the group a name, for example \"Mares, morning\".");
  const days = f.getAll("days").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!days.length) return bad("Pick at least one day.");
  const t = (k: string) => { const v = str(f, k, 5); return /^\d\d:\d\d$/.test(v) ? v : null; };
  const place = str(f, "place", 40);
  const animals = f.getAll("horses").map(String).filter(isUuid).slice(0, 100);
  const id = str(f, "id", 40);
  const r = await saveTurnout(barn, id || null, { name, placeId: isUuid(place) ? place : null, days, outAt: t("out"), inAt: t("in"), animalIds: animals, notes: str(f, "notes", 1000) || null });
  return must(r) ?? done(id ? `Saved changes to "${name}".` : `Added "${name}".`, r.ok ? r.id : undefined);
});
export const deleteTurnoutAction = async (id: string) => wrap(async () => (!isUuid(id) ? bad("That group is gone.") : must(await deleteRow("turnout_groups", id)) ?? done("Group deleted.")));

// ---- feed
export const feedTickAction = async (plan: string, on: boolean, ateAll: boolean | null) => wrap(async () => {
  if (!isUuid(plan)) return bad("That feeding is gone.");
  const r = await feedTick(plan, todayIn(await getTz()), on, ateAll);
  return must(r) ?? done(on ? "Fed." : "Unticked.");
});
export const addFeedItemAction = async (_: ActionResult | null, f: FormData) => wrap(async () => {
  const horse = str(f, "horse", 40), time = str(f, "time", 10), kind = str(f, "kind", 12), product = str(f, "product", 120);
  const typed = str(f, "amount", 20), read = typed ? readNumber(typed, ANY_AMOUNT) : null;
  if (read && !read.ok) return bad(WHY_WORDS[read.why]);
  const amount = read ? read.value : null;
  if (!isUuid(horse) || !(await getHorse(horse))) return bad("Pick a horse.");
  if (!(TIMES as readonly string[]).includes(time)) return bad("Pick a feeding time.");
  if (!(FEED_KINDS as readonly string[]).includes(kind)) return bad("Pick what kind of feed it is.");
  if (!product) return bad("Say what the horse gets, for example \"Coastal hay\".");
  const p = await ensurePlan(horse, time);
  if (!p.ok) return bad(p.error);
  const r = await addFeedItem(p.id, { kind, product, amount, unit: str(f, "unit", 20) || null, soaked: f.get("soaked") === "on" });
  return must(r) ?? done(`Added ${product}.`, r.ok ? r.id : undefined);
});
export const deleteFeedItemAction = async (id: string) => wrap(async () => (!isUuid(id) ? bad("That item is gone.") : must(await deleteRow("feed_items", id)) ?? done("Removed.")));

// ---- stock
export const saveStockAction = async (_: ActionResult | null, f: FormData) => wrap(async () => {
  const name = str(f, "name", 120), kind = str(f, "kind", 14);
  const have = str(f, "on_hand", 20), daily = str(f, "use", 20);
  const why = numberProblem(have, ANY_AMOUNT) || numberProblem(daily, ANY_AMOUNT);
  if (why) return bad(why);
  const onHand = have ? numberIn(have, ANY_AMOUNT) : null, use = daily ? numberIn(daily, ANY_AMOUNT) : null;
  const reorder = numOrNull(str(f, "reorder", 4)) ?? 7;
  if (!name) return bad("Give it a name, for example \"Coastal hay\".");
  if (!(STOCK_KINDS as readonly string[]).includes(kind)) return bad("Pick what kind of supply it is.");
  if (onHand == null) return bad("How much is on hand? Enter 0 or more.");
  if (!Number.isInteger(reorder) || reorder < 0 || reorder > 365) return bad("Warn me when days left is a whole number from 0 to 365.");
  const id = str(f, "id", 40);
  const r = await saveStock(id || null, { name, kind, unit: str(f, "unit", 20) || null, onHand, usePerDay: use, reorderDays: reorder, notes: str(f, "notes", 500) || null });
  return must(r) ?? done(id ? `Saved changes to "${name}".` : `Added "${name}".`, r.ok ? r.id : undefined);
});
export const deleteStockAction = async (id: string) => wrap(async () => (!isUuid(id) ? bad("That item is gone.") : must(await deleteRow("inventory_items", id)) ?? done("Removed.")));

// ---- tack
export const saveTackAction = async (_: ActionResult | null, f: FormData) => wrap(async () => {
  const name = str(f, "name", 120), kind = str(f, "kind", 10), horse = str(f, "horse", 40);
  if (!name) return bad("Give it a name, for example \"Western saddle, 16 inch\".");
  if (!(TACK_KINDS as readonly string[]).includes(kind)) return bad("Pick what kind of tack it is.");
  if (horse && (!isUuid(horse) || !(await getHorse(horse)))) return bad("That horse isn't on your list.");
  const fit = str(f, "fit", 600);
  const id = str(f, "id", 40);
  const r = await saveTack(id || null, { name, kind, serial: str(f, "serial", 80) || null, animalId: horse || null, brand: str(f, "brand", 80) || null, size: str(f, "size", 40) || null,
    fit: fit || null, fitOn: fit ? todayIn(await getTz()) : null, notes: str(f, "notes", 1000) || null });
  return must(r) ?? done(id ? `Saved changes to "${name}".` : `Added "${name}".`, r.ok ? r.id : undefined);
});
export const deleteTackAction = async (id: string) => wrap(async () => (!isUuid(id) ? bad("That item is gone.") : must(await deleteRow("equipment", id)) ?? done("Removed.")));

// ---- ration to feed plan
export async function rationToPlanAction(horse: string, weightLb: number, work: string, meals: number, at: number, times: string[]): Promise<ActionResult> {
  return wrap(async () => {
    if (!isUuid(horse) || !(await getHorse(horse))) return bad("Pick a horse.");
    if (!WORK.some((w) => w.key === work)) return bad("Pick how hard the horse works.");
    const r = ration({ weightLb, work: work as Work, meals });
    if (!r.ok) return bad(r.error);
    const picked = times.filter((t) => (TIMES as readonly string[]).includes(t));
    if (!picked.length) return bad("Pick at least one feeding time.");
    const items = planItems(r, Math.min(1, Math.max(0, at)));
    if (!items.length) return bad("This ration has nothing to feed per meal.");
    for (const time of picked) {
      const p = await ensurePlan(horse, time);
      if (!p.ok) return bad(p.error);
      for (const it of items) {
        const a = await addFeedItem(p.id, { ...it, soaked: false });
        if (!a.ok) return bad(a.error);
      }
    }
    return done(`Saved as a feed plan: ${picked.length} ${picked.length === 1 ? "feeding" : "feedings"}.`);
  });
}
