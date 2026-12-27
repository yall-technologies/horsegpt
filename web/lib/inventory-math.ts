// Stock math: days left, use per day from feed plans, reorder and shopping list, cost per month, expiry, deliveries,
// count history, and taking a given medicine dose out of stock. Pure functions, unit-tested in
// tests/unit/inventory-math.test.mjs. (The cattle stock screen uses lib/stock-use.ts: that is a different thing.)
import { daysBetween } from "./care-dates.ts";

import { unitWord } from "./unit-words.ts";
import { need } from "../src/core/data/need.ts";
export const DAYS_PER_MONTH = 30;
export const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

const UNIT_ALIASES: Record<string, string> = {
  lb: "lb", lbs: "lb", pound: "lb", pounds: "lb", kg: "kg", kgs: "kg", g: "g", gram: "g", grams: "g", oz: "oz", ml: "ml", l: "l",
  scoop: "scoop", scoops: "scoop", flake: "flake", flakes: "flake", bale: "bale", bales: "bale", bag: "bag", bags: "bag", dose: "dose", doses: "dose",
  tube: "tube", tubes: "tube", syringe: "syringe", syringes: "syringe", tablet: "tablet", tablets: "tablet", tab: "tablet", bottle: "bottle", bottles: "bottle",
  mg: "mg", cup: "cup", cups: "cup", can: "can", cans: "can", gallon: "gal", gallons: "gal", gal: "gal",
};
export const unitKey = (u: string | null | undefined) => { const n = norm(u); return UNIT_ALIASES[n] ?? n; };

/** Amount in a common unit when two units are a plain conversion apart (lb and kg, g and kg, ml and l). Null when they are not. */
export function convert(amount: number, from: string | null | undefined, to: string | null | undefined): number | null {
  const a = unitKey(from), b = unitKey(to);
  if (a === b) return amount;
  const F: Record<string, Record<string, number>> = {
    lb: { kg: 0.45359237, g: 453.59237, oz: 16 }, kg: { lb: 2.2046226, g: 1000 }, g: { kg: 0.001, lb: 0.0022046226, oz: 0.0352739619, mg: 1000 }, mg: { g: 0.001, kg: 0.000001 },
    oz: { lb: 0.0625, g: 28.349523 }, l: { ml: 1000 }, ml: { l: 0.001 }, gal: { l: 3.78541, ml: 3785.41 },
  };
  const k = F[a]?.[b];
  return k == null ? null : amount * k;
}

/** Does a feed line (product name) belong to a stock item? Every word of the stock name must appear in the product, or the other way round. */
export function sameProduct(stockName: string, product: string): boolean {
  const a = norm(stockName).split(" ").filter(Boolean), b = norm(product).split(" ").filter(Boolean);
  if (!a.length || !b.length) return false;
  const stem = (w: string) => w.replace(/(es|s)$/, "");
  const has = (list: string[], w: string) => list.some((x) => stem(x) === stem(w));
  return a.every((w) => has(b, w)) || b.every((w) => has(a, w));
}

export type FeedLineLike = { product: string; amount: number | null; unit: string | null };
export type FeedPlanLike = { items: FeedLineLike[] };

/** How much a stock item is used each day by all feed plans (one plan = one feeding of one horse). Lines in a unit that cannot be converted are counted aside. */
export function useFromFeedPlans(stock: { name: string; unit: string | null }, plans: FeedPlanLike[]): { perDay: number; lines: number; skipped: number } {
  let perDay = 0, lines = 0, skipped = 0;
  for (const p of plans) for (const it of p.items) {
    if (!sameProduct(stock.name, it.product) || it.amount == null || !(it.amount > 0)) continue;
    const amt = convert(it.amount, it.unit ?? stock.unit, stock.unit);
    if (amt == null) { skipped++; continue; }
    perDay += amt; lines++;
  }
  return { perDay: Math.round(perDay * 1000) / 1000, lines, skipped };
}

/** The use per day to count with: from feed plans (when switched on) plus what was typed by hand. */
export function effectiveUse(manual: number | null, fromFeed: number | null, useFeed: boolean): number | null {
  const m = manual != null && manual > 0 ? manual : 0;
  const f = useFeed && fromFeed != null ? fromFeed : 0;
  const t = m + f;
  return t > 0 ? Math.round(t * 1000) / 1000 : null;
}

export const daysLeft = (onHand: number, perDay: number | null): number | null => (perDay != null && perDay > 0 ? Math.round((onHand / perDay) * 10) / 10 : null);
export const runOutOn = (today: string, left: number | null): string | null => (left == null ? null : addDaysYmd(today, Math.floor(left)));
function addDaysYmd(ymd: string, n: number) { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

/** At or under the reorder point (days of stock left), or out. */
export const needsReorder = (onHand: number, perDay: number | null, reorderDays: number) => onHand <= 0 || (daysLeft(onHand, perDay) ?? Infinity) <= reorderDays;
/** The amount at which to reorder (the reorder point), in the item's own unit. */
export const reorderPoint = (perDay: number | null, reorderDays: number) => (perDay != null && perDay > 0 ? Math.round(perDay * reorderDays * 100) / 100 : null);

export type ShopItem = { id: string; name: string; unit: string | null; onHand: number; perDay: number | null; reorderDays: number; packSize: number | null; price: number | null; vendor: string | null };
export type ShopLine = { id: string; name: string; unit: string | null; buy: number; packs: number | null; cost: number | null; why: string; vendor: string | null };

/** What to buy to get back to `targetDays` of stock (default 30), in whole packs when a pack size is known. */
export function shoppingList(items: ShopItem[], targetDays = 30): ShopLine[] {
  const out: ShopLine[] = [];
  for (const s of items) {
    if (!needsReorder(s.onHand, s.perDay, s.reorderDays)) continue;
    const need = s.perDay != null && s.perDay > 0 ? Math.max(0, s.perDay * targetDays - s.onHand) : 0;
    let buy = need, packs: number | null = null;
    if (s.packSize && s.packSize > 0) { packs = Math.max(1, Math.ceil(need / s.packSize)); buy = packs * s.packSize; }
    else buy = Math.ceil(need);
    if (buy <= 0) buy = s.packSize ?? 1;
    const left = daysLeft(s.onHand, s.perDay);
    out.push({ id: s.id, name: s.name, unit: s.unit, buy, packs, cost: s.price != null ? Math.round(s.price * buy * 100) / 100 : null,
      why: s.onHand <= 0 ? "Out" : left != null ? `${left} day${left === 1 ? "" : "s"} left` : "Low", vendor: s.vendor });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Plain text for copy and share. */
export function shoppingText(lines: ShopLine[], title = "Barn shopping list"): string {
  const money = (n: number) => `$${n.toFixed(2)}`;
  const rows = lines.map((l) => `- ${l.name}: ${l.buy}${l.unit ? ` ${unitWord(l.buy, l.unit)}` : ""}${l.packs ? ` (${l.packs} pack${l.packs === 1 ? "" : "s"})` : ""}${l.cost != null ? `, about ${money(l.cost)}` : ""} (${l.why})`);
  const total = lines.reduce((s, l) => s + (l.cost ?? 0), 0);
  return [title, ...rows, ...(total > 0 ? [`Total about ${money(total)}`] : [])].join("\n");
}

/** Cost of one item per 30 days at its daily use. Null without a price or a use. */
export const costPerMonth = (pricePerUnit: number | null, perDay: number | null) => (pricePerUnit != null && perDay != null && perDay > 0 ? Math.round(pricePerUnit * perDay * DAYS_PER_MONTH * 100) / 100 : null);

/** A delivery: add to stock. */
export const receive = (onHand: number, qty: number) => Math.round((onHand + Math.max(0, qty)) * 1000) / 1000;

// ---- expiry ----------------------------------------------------------------
export type ExpiryState = { state: "expired" | "soon" | "ok" | "none"; days: number | null };
export function expiryState(expiresOn: string | null | undefined, today: string, warnDays = 30): ExpiryState {
  if (!expiresOn) return { state: "none", days: null };
  const days = daysBetween(today, expiresOn);
  return { state: days < 0 ? "expired" : days <= warnDays ? "soon" : "ok", days };
}

// ---- count history -----------------------------------------------------------
export type Count = [string, number]; // [day, how many on hand]
export const MAX_COUNTS = 8;
export function addCount(counts: Count[], day: string, qty: number): Count[] {
  const rest = counts.filter(([d]) => d !== day);
  return [...rest, [day, qty] as Count].sort((a, b) => a[0].localeCompare(b[0])).slice(-MAX_COUNTS);
}
/** Use per day seen between the first and last counts, ignoring days a delivery came in (count went up). Null with fewer than 2 usable counts. */
export function useFromCounts(counts: Count[]): number | null {
  let used = 0, days = 0;
  for (let i = 1; i < counts.length; i++) {
    const [d0, q0] = need(counts[i - 1], "count"), [d1, q1] = need(counts[i], "count");
    const dd = daysBetween(d0, d1);
    if (dd <= 0 || q1 > q0) continue;
    used += q0 - q1; days += dd;
  }
  return days > 0 ? Math.round((used / days) * 1000) / 1000 : null;
}

// ---- extras kept in the notes box (the table has no spare column; notes holds 500 characters) ----
export type Extras = { price?: number; lot?: string; exp?: string; feed?: boolean; pack?: number; vendor?: string; counts?: Count[] };
const TAG = "\n[[";
export function packNotes(text: string | null, e: Extras): { ok: true; notes: string | null } | { ok: false; error: string } {
  const clean: Record<string, unknown> = {};
  if (e.price != null) clean.p = e.price;
  if (e.lot) clean.l = e.lot.slice(0, 30);
  if (e.exp) clean.x = e.exp;
  if (e.feed) clean.f = 1;
  if (e.pack != null) clean.k = e.pack;
  if (e.vendor) clean.v = e.vendor.slice(0, 30);
  if (e.counts?.length) clean.c = e.counts.slice(-MAX_COUNTS);
  const body = (text ?? "").trim();
  const tail = Object.keys(clean).length ? `${TAG}${JSON.stringify(clean)}]]` : "";
  const room = 500 - tail.length;
  if (room < 0) return { ok: false, error: "Too much detail to save in one item. Shorten the lot number, store or notes." };
  if (body.length > room) return { ok: false, error: `Notes are too long by ${body.length - room} characters (the lot, price and count history share the same space).` };
  const out = body + tail;
  return { ok: true, notes: out || null };
}
export function unpackNotes(notes: string | null | undefined): { text: string | null; extras: Extras } {
  const raw = notes ?? "";
  const i = raw.indexOf(TAG);
  if (i < 0 || !raw.endsWith("]]")) return { text: raw.trim() || null, extras: {} };
  try {
    const j = JSON.parse(raw.slice(i + TAG.length, -2)) as Record<string, unknown>;
    const counts = Array.isArray(j.c) ? (j.c as unknown[]).flatMap((x) => (Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "number" ? [[x[0], x[1]] as Count] : [])) : undefined;
    return { text: raw.slice(0, i).trim() || null, extras: {
      price: typeof j.p === "number" ? j.p : undefined, lot: typeof j.l === "string" ? j.l : undefined, exp: typeof j.x === "string" ? j.x : undefined,
      feed: j.f === 1 ? true : undefined, pack: typeof j.k === "number" ? j.k : undefined, vendor: typeof j.v === "string" ? j.v : undefined, counts } };
  } catch { return { text: raw.trim() || null, extras: {} }; }
}

// ---- medicine given -> stock ---------------------------------------------------
const COUNTED_BY_ITEM = new Set(["dose", "tube", "syringe", "tablet", "bottle", "can"]);
export type Take = { ok: true; take: number; words: string } | { ok: false; words: string };
/** How much to take out of stock when one dose is given. Same unit (or a plain conversion) takes the dose amount; stock counted in tubes, syringes, tablets or doses takes 1; anything else cannot be worked out. */
export function stockTake(dose: { amount: number | null; unit: string | null }, stock: { name: string; unit: string | null }): Take {
  const su = unitKey(stock.unit);
  if (dose.amount != null && dose.amount > 0 && dose.unit) {
    const c = convert(dose.amount, dose.unit, stock.unit);
    if (c != null) return { ok: true, take: Math.round(c * 1000) / 1000, words: `${Math.round(c * 1000) / 1000} ${stock.unit ?? ""} taken out of ${stock.name}`.replace(/\s+/g, " ") };
  }
  if (COUNTED_BY_ITEM.has(su)) return { ok: true, take: 1, words: `1 ${stock.unit} taken out of ${stock.name}` };
  return { ok: false, words: `${stock.name} is counted in ${stock.unit ?? "no unit"}, the dose is not: change one to match to take doses out of stock automatically.` };
}
/** The stock item a drug name belongs to (medicine kind first). */
export function stockForDrug<T extends { name: string; kind: string }>(drug: string, items: T[]): T | null {
  const hits = items.filter((s) => sameProduct(s.name, drug));
  return hits.find((s) => s.kind === "medicine") ?? hits[0] ?? null;
}
