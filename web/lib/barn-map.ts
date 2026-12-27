// Barn map, turnout schedule, conflicts and pasture rest (pure, no database).
// Map spots live in barn_places.map_x / map_y / map_w / map_h: whole numbers 0 to 10000 = hundredths of a percent of the map.
import { daysBetween, weekday } from "./care-dates.ts";

import { need } from "../src/core/data/need.ts";
export const MAP_MAX = 10000;
export type Rect = { x: number; y: number; w: number; h: number };
export type PlaceGeo = { id: string; name: string; kind: string; capacity: number | null; notes: string | null; rect: Rect | null };
export type Stay = { id: string; placeId: string; animalId: string; startsOn: string; endsOn: string | null };
export type Group = { id: string; name: string; placeId: string | null; days: number[]; outAt: string | null; inAt: string | null; animalIds: string[]; notes: string | null };
export type HorseLite = { id: string; name: string; sex: string | null };

const SIZE: Record<string, [number, number]> = { stall: [800, 900], paddock: [1600, 1400], pasture: [2600, 2000], arena: [3000, 1800], round_pen: [1200, 1200], wash_rack: [900, 900], other: [1000, 1000] };
export const sizeFor = (kind: string): { w: number; h: number } => { const [w, h] = SIZE[kind] ?? need(SIZE.other, "other size"); return { w, h }; };
export const clampRect = (r: Rect): Rect => {
  const w = Math.max(300, Math.min(MAP_MAX, Math.round(r.w))), h = Math.max(300, Math.min(MAP_MAX, Math.round(r.h)));
  return { w, h, x: Math.max(0, Math.min(MAP_MAX - w, Math.round(r.x))), y: Math.max(0, Math.min(MAP_MAX - h, Math.round(r.y))) };
};
/** Spots for places not yet on the map: filled left to right, row by row, below the placed ones. Not saved until the person drags. */
export function autoLayout(places: PlaceGeo[]): Map<string, Rect> {
  const out = new Map<string, Rect>();
  let x = 200, y = 200, rowH = 0;
  for (const p of places) {
    if (p.rect) { out.set(p.id, p.rect); continue; }
    const s = sizeFor(p.kind);
    if (x + s.w > MAP_MAX - 200) { x = 200; y += rowH + 200; rowH = 0; }
    out.set(p.id, clampRect({ x, y, ...s }));
    x += s.w + 200; rowH = Math.max(rowH, s.h);
  }
  return out;
}

// ---- who is where now -------------------------------------------------------------------------
export function currentStays(stays: Stay[], today: string): Map<string, Stay> {
  const cur = new Map<string, Stay>();
  for (const a of stays) if (a.startsOn <= today && (!a.endsOn || a.endsOn >= today)) { const c = cur.get(a.animalId); if (!c || a.startsOn >= c.startsOn) cur.set(a.animalId, a); }
  return cur;
}

// ---- dragging horses and walking order --------------------------------------------------------
/** The box under a point, in map units. Later boxes are drawn on top, so they win. */
export function boxAt(point: { x: number; y: number }, boxes: { id: string; rect: Rect }[]): string | null {
  return boxes.findLast(({ rect: r }) => point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h)?.id ?? null;
}
/** Where each horse is after today's moves: a stay that ends today is already over, or a horse taken out would still show. */
export function openStays<T extends Stay>(stays: T[], today: string): Map<string, T> {
  const cur = new Map<string, T>();
  for (const a of stays) if (!a.endsOn || a.endsOn > today) { const c = cur.get(a.animalId); if (!c || a.startsOn >= c.startsOn) cur.set(a.animalId, a); }
  return cur;
}
/** Each placed horse's turn when you walk the barn: places in name order, with "Stall 2" before "Stall 10". */
export function walkOrder(places: { id: string; name: string }[], stays: Stay[], today: string): Record<string, number> {
  const turn = new Map([...places].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).map((p, i) => [p.id, i]));
  const out: Record<string, number> = {};
  for (const [horse, stay] of openStays(stays, today)) { const i = turn.get(stay.placeId); if (i !== undefined) out[horse] = i; }
  return out;
}
/** By stall when `turns` is given, with horses in no place last; by name otherwise and within one place. */
export function sortHorseRows<T extends { animalId: string; name: string }>(rows: T[], turns: Record<string, number> | null): T[] {
  const turn = (r: T) => turns?.[r.animalId] ?? Number.MAX_SAFE_INTEGER;
  return [...rows].sort((a, b) => turn(a) - turn(b) || a.name.localeCompare(b.name, "en", { numeric: true }));
}

// ---- horse notes that matter for turnout ------------------------------------------------------
export const FLAG_WORDS: Record<string, string> = { kicker: "Kicks other horses", bites: "Bites or pins ears at others", in_season: "Mare in season", loner: "Does best alone" };
export const FLAGS = Object.keys(FLAG_WORDS);
export type FlagRecord = { animalId: string | null; date: string; createdAt: string; flags: string[] };
/** Each horse's newest turnout-note record decides its flags (a record with none clears them). */
export function flagsByHorse(records: FlagRecord[]): Map<string, string[]> {
  const best = new Map<string, FlagRecord>();
  for (const r of records) {
    if (!r.animalId) continue;
    const c = best.get(r.animalId);
    if (!c || `${r.date}${r.createdAt}` > `${c.date}${c.createdAt}`) best.set(r.animalId, r);
  }
  return new Map([...best].map(([k, v]) => [k, v.flags.filter((f) => FLAGS.includes(f))]));
}

// ---- turnout ----------------------------------------------------------------------------------
const mins = (t: string | null) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
export const sameTime = (a: Group, b: Group) => {
  const [ao, ai, bo, bi] = [mins(a.outAt), mins(a.inAt), mins(b.outAt), mins(b.inAt)];
  if (ao == null || ai == null || bo == null || bi == null) return false;
  return ao < bi && bo < ai;
};
export const shareDay = (a: Group, b: Group) => a.days.some((d) => b.days.includes(d));

export type Conflict = { groupId: string; level: "warn" | "check"; text: string };
export function turnoutConflicts(groups: Group[], places: { id: string; name: string; capacity: number | null }[], horses: HorseLite[], flags: Map<string, string[]>): Conflict[] {
  const out: Conflict[] = [];
  const name = (id: string) => horses.find((h) => h.id === id)?.name ?? "A horse";
  const place = new Map(places.map((p) => [p.id, p]));
  const has = (id: string, f: string) => (flags.get(id) ?? []).includes(f);
  for (const g of groups) {
    const ids = [...new Set(g.animalIds)];
    for (const id of ids) {
      const others = ids.filter((x) => x !== id).map(name);
      if (!others.length) continue;
      const sex = horses.find((h) => h.id === id)?.sex;
      if (has(id, "kicker")) out.push({ groupId: g.id, level: "warn", text: `${name(id)} kicks other horses and goes out with ${others.join(", ")}.` });
      if (has(id, "bites")) out.push({ groupId: g.id, level: "check", text: `${name(id)} bites or pins ears at others and goes out with ${others.join(", ")}.` });
      if (has(id, "loner")) out.push({ groupId: g.id, level: "warn", text: `${name(id)} does best alone but goes out with ${others.join(", ")}.` });
      if (sex === "stallion") out.push({ groupId: g.id, level: "warn", text: `${name(id)} is a stallion and goes out with ${others.join(", ")}.` });
      if (has(id, "in_season")) out.push({ groupId: g.id, level: ids.some((o) => horses.find((h) => h.id === o)?.sex === "stallion") ? "warn" : "check", text: `${name(id)} is in season and goes out with ${others.join(", ")}.` });
    }
    const p = g.placeId ? place.get(g.placeId) : null;
    if (p?.capacity && ids.length > p.capacity) out.push({ groupId: g.id, level: "warn", text: `${ids.length} horses in this group, but ${p.name} has room for ${p.capacity}.` });
  }
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
    const a = need(groups[i], "groups[i]"), b = need(groups[j], "groups[j]");
    if (!shareDay(a, b) || !sameTime(a, b)) continue;
    for (const id of a.animalIds.filter((x) => b.animalIds.includes(x))) out.push({ groupId: a.id, level: "warn", text: `${name(id)} is in both "${a.name}" and "${b.name}" at the same time.` });
    if (a.placeId && a.placeId === b.placeId) {
      const p = place.get(a.placeId);
      const all = new Set([...a.animalIds, ...b.animalIds]);
      if (p?.capacity && all.size > p.capacity) out.push({ groupId: a.id, level: "warn", text: `"${a.name}" and "${b.name}" are both in ${p.name} at once: ${all.size} horses, room for ${p.capacity}.` });
      else out.push({ groupId: a.id, level: "check", text: `"${a.name}" and "${b.name}" are both in ${p?.name ?? "the same place"} at the same time.` });
    }
  }
  return out;
}
export const groupsOn = (groups: Group[], dow: number) => groups.filter((g) => g.days.includes(dow)).sort((a, b) => (mins(a.outAt) ?? 0) - (mins(b.outAt) ?? 0));
/** Bar position on a timeline from `from` to `to` hours, in percent. */
export function barSpan(g: Group, from = 5, to = 21) {
  const o = mins(g.outAt), i = mins(g.inAt);
  if (o == null || i == null || i <= o) return null;
  const span = (to - from) * 60;
  const left = Math.max(0, ((o - from * 60) / span) * 100), right = Math.min(100, ((i - from * 60) / span) * 100);
  return right > left ? { left, width: right - left } : null;
}

// ---- pasture rest -----------------------------------------------------------------------------
/** "Rest days: 21" in a place's notes is the barn's own rest target (no default is suggested). */
export const restTarget = (notes: string | null): number | null => { const m = /rest days?:\s*(\d{1,3})/i.exec(notes ?? ""); return m ? Number(m[1]) : null; };
export const withRestTarget = (notes: string | null, days: number | null): string | null => {
  const rest = (notes ?? "").replace(/\n?rest days?:\s*\d{0,3}[^\S\n]*/gi, "").trim();
  const out = days ? `${rest}${rest ? "\n" : ""}Rest days: ${days}` : rest;
  return out.slice(0, 1000) || null;
};
export const stripRest = (notes: string | null) => (notes ?? "").replace(/\n?rest days?:\s*\d{0,3}[^\S\n]*/gi, "").trim();
export type Rest = { state: "in_use" | "resting" | "never"; restDays: number | null; target: number | null; ready: boolean; lastUsed: string | null };
export function pastureRest(place: { id: string; notes: string | null }, stays: Stay[], groups: Group[], today: string): Rest {
  const target = restTarget(place.notes);
  const mine = stays.filter((s) => s.placeId === place.id);
  const inUse = mine.some((s) => s.startsOn <= today && (!s.endsOn || s.endsOn >= today)) || groups.some((g) => g.placeId === place.id && g.animalIds.length > 0 && g.days.length > 0);
  if (inUse) return { state: "in_use", restDays: 0, target, ready: false, lastUsed: today };
  const ends = mine.map((s) => s.endsOn ?? s.startsOn).filter((d) => d <= today).sort();
  const last = ends.at(-1) ?? null;
  if (!last) return { state: "never", restDays: null, target, ready: false, lastUsed: null };
  const restDays = daysBetween(last, today);
  return { state: "resting", restDays, target, ready: target != null && restDays >= target, lastUsed: last };
}
export const dowOf = weekday;
