// Arena and course designer: item types, presets and measuring. Pure, unit-tested.
// Items are stored as in horsegpt.arena_designs.items: x and y are 0-1 across the width and along the length,
// r is degrees. Sizes are in metres in the database; screens show feet or metres by the member's units.
import { M_PER_FT } from "../units.ts";

export type ItemType = "barrel" | "jump" | "cone" | "pole" | "letter" | "marker" | "line";
export const ITEM_TYPES: { t: ItemType; label: string }[] = [
  { t: "barrel", label: "Barrel" }, { t: "cone", label: "Cone" }, { t: "jump", label: "Jump" },
  { t: "pole", label: "Ground pole" }, { t: "marker", label: "Marker" }, { t: "letter", label: "Letter" }, { t: "line", label: "Start line" },
];
export const isItemType = (t: unknown): t is ItemType => ITEM_TYPES.some((x) => x.t === t);
export type ArenaItem = { t: ItemType; x: number; y: number; r: number; label?: string };
export type Design = { title: string; kind: "arena" | "course" | "pattern" | "dressage"; widthM: number; lengthM: number; items: ArenaItem[] };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const r2 = (v: number) => Math.round(v * 10000) / 10000;

/** Cleans items from a form or the database: known types, inside the arena, at most 200. */
export function cleanItems(raw: unknown): ArenaItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ArenaItem[] = [];
  for (const it of raw.slice(0, 200)) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    if (!isItemType(o.t)) continue;
    const x = Number(o.x), y = Number(o.y), r = Number(o.r ?? 0);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const label = typeof o.label === "string" ? o.label.trim().slice(0, 12) : "";
    out.push({ t: o.t, x: r2(clamp01(x)), y: r2(clamp01(y)), r: Number.isFinite(r) ? ((Math.round(r) % 360) + 360) % 360 : 0, ...(label ? { label } : {}) });
  }
  return out;
}

/** Metres between two items' centres. */
export function distanceM(a: ArenaItem, b: ArenaItem, widthM: number, lengthM: number): number {
  return Math.hypot((a.x - b.x) * widthM, (a.y - b.y) * lengthM);
}

const ft = (v: number) => v * M_PER_FT;
const at = (xM: number, yM: number, w: number, l: number, t: ItemType, extra: Partial<ArenaItem> = {}): ArenaItem =>
  ({ t, x: r2(xM / w), y: r2(yM / l), r: 0, ...extra });

export type Preset = { key: string; title: string; about: string; build: () => Design };

// Standard barrel pattern: barrels 1 and 2 are 90 ft apart, barrel 3 is 105 ft from each, and the start/finish
// line is 60 ft before barrels 1 and 2. (WPRA / NBHA standard pattern; rule books at wpra.com and nbha.com.
// Arenas that are too small use a reduced pattern: follow the event's own rules.)
function cloverleaf(): Design {
  const w = ft(130), l = ft(200);
  const b1 = { x: ft(20), y: ft(60) }, b2 = { x: ft(110), y: ft(60) };
  const b3 = { x: ft(65), y: ft(60) + Math.sqrt(ft(105) ** 2 - ft(45) ** 2) };
  return {
    title: "Barrel cloverleaf (standard)", kind: "pattern", widthM: Math.round(w * 10) / 10, lengthM: Math.round(l * 10) / 10,
    items: [
      at(b1.x, b1.y, w, l, "barrel", { label: "1" }), at(b2.x, b2.y, w, l, "barrel", { label: "2" }), at(b3.x, b3.y, w, l, "barrel", { label: "3" }),
      at(ft(65), 0, w, l, "line", { label: "Start" }),
    ],
  };
}

// Pole bending: six poles in a line, 21 ft apart, the first 21 ft from the start line (NBHA / high school rodeo standard).
function poleBending(): Design {
  const w = ft(80), l = ft(160);
  return {
    title: "Pole bending (6 poles, 21 ft)", kind: "pattern", widthM: Math.round(w * 10) / 10, lengthM: Math.round(l * 10) / 10,
    items: [
      ...Array.from({ length: 6 }, (_, i) => at(ft(40), ft(21 * (i + 1)), w, l, "cone", { label: String(i + 1) })),
      at(ft(40), 0, w, l, "line", { label: "Start" }),
    ],
  };
}

// Dressage letters: standard placement (see lib/tools/dressage.ts).
function dressage(lengthM: 40 | 60): Design {
  const w = 20;
  const side = lengthM === 40 ? [["K", "F", 6], ["E", "B", 20], ["H", "M", 34]] : [["K", "F", 6], ["V", "P", 18], ["E", "B", 30], ["S", "R", 42], ["H", "M", 54]];
  const items: ArenaItem[] = [at(10, 0, w, lengthM, "letter", { label: "A" }), at(10, lengthM, w, lengthM, "letter", { label: "C" })];
  for (const [left, right, y] of side as [string, string, number][]) {
    items.push(at(0, y, w, lengthM, "letter", { label: left }), at(20, y, w, lengthM, "letter", { label: right }));
  }
  items.push(at(10, lengthM / 2, w, lengthM, "marker", { label: "X" }));
  return { title: `Dressage arena 20 × ${lengthM} m`, kind: "dressage", widthM: 20, lengthM, items };
}

export const PRESETS: Preset[] = [
  { key: "cloverleaf", title: "Barrel cloverleaf", about: "Standard spacing: 90 ft between 1 and 2, 105 ft to 3, 60 ft from the start line.", build: cloverleaf },
  { key: "poles", title: "Pole bending", about: "Six poles 21 ft apart, the first 21 ft from the start line.", build: poleBending },
  { key: "dressage40", title: "Dressage 20 × 40 m", about: "Small arena with its letters.", build: () => dressage(40) },
  { key: "dressage60", title: "Dressage 20 × 60 m", about: "Large arena with its letters.", build: () => dressage(60) },
  { key: "blank", title: "Blank arena", about: "Start from an empty arena and add what you need.", build: () => ({ title: "My arena", kind: "arena", widthM: 40, lengthM: 60, items: [] }) },
];
export const presetByKey = (k: string) => PRESETS.find((p) => p.key === k) ?? null;
