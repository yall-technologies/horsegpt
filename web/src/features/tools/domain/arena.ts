import { need } from "../../../core/data/need.ts";
import { ftToM, mToFt } from "../../../../lib/units-system.ts";

// Arena and course designer: elements, distances and stride counts. Templates are in arena-templates.ts, the rule checks in arena-checks.ts.
// Pure logic (no app imports; unit-tested in tests/unit/arena.test.mjs).
// Coordinates are in the layout's unit (feet or metres): x across the arena width, y down its length, (0,0) top-left.

export type ElType = "barrel" | "jump" | "oxer" | "pole" | "upright" | "cone" | "start" | "letter";
export type ArenaEl = { id: string; type: ElType; x: number; y: number; rot: number; label?: string };
export type LengthUnit = "ft" | "m";
export const LAYOUT_KINDS = ["barrels", "jumps", "poles", "custom"] as const;
export type Layout = { name: string; kind: (typeof LAYOUT_KINDS)[number]; unit: LengthUnit; width: number; length: number; stride: number; elements: ArenaEl[] };
export type Leg = { from: ArenaEl; to: ArenaEl; fromNo: string; toNo: string; distance: number; strides: number | null };

export const EL_TYPES: ElType[] = ["barrel", "jump", "oxer", "pole", "upright", "cone", "start", "letter"];
export const EL_NAMES: Record<ElType, string> = { barrel: "Barrel", jump: "Jump", oxer: "Oxer (wide jump)", pole: "Ground pole", upright: "Bending pole", cone: "Cone", start: "Start/finish line", letter: "Letter" };

/** Size of each element in feet: across its line, and its depth. */
export const EL_SIZE_FT: Record<ElType, { w: number; d: number }> = {
  barrel: { w: 2, d: 2 }, cone: { w: 1.2, d: 1.2 }, jump: { w: 12, d: 1 }, oxer: { w: 12, d: 4 }, pole: { w: 12, d: 0.5 }, upright: { w: 1, d: 1 },
  start: { w: 24, d: 0.6 }, letter: { w: 3, d: 3 },
};
/** Feet in the layout's own unit. */
export const fromFt = (ft: number, u: LengthUnit) => (u === "m" ? ftToM(ft) : ft);
export const elSize = (t: ElType, u: LengthUnit) => ({ w: fromFt(EL_SIZE_FT[t].w, u), d: fromFt(EL_SIZE_FT[t].d, u) });

/** Take-off plus landing room for a jump, in feet (6 ft each side, the usual rule of thumb). */
export const JUMP_ROOM_FT = 12;
const isJump = (t: ElType) => t === "jump" || t === "oxer";

const TENTHS = 10;
const FULL_TURN = 360;
export const round1 = (n: number) => Math.round(n * TENTHS) / TENTHS;
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Strides between two elements for a stride length. Between two jumps the take-off and landing room is taken off
 * first, so 60 ft between fences is 4 strides at 12 ft. Elsewhere it is the distance divided by the stride.
 */
export function strideCount(distance: number, stride: number, a: ElType, b: ElType, unit: LengthUnit = "ft"): number | null {
  if (!(stride > 0) || !(distance > 0)) return null;
  const room = isJump(a) && isJump(b) ? fromFt(JUMP_ROOM_FT, unit) : 0;
  return round1(Math.max(0, distance - room) / stride);
}

/** Letters mark the arena; they are not part of the course. */
export const inCourse = (e: ArenaEl) => e.type !== "letter";

/** Course numbers: the start line is "Start", a letter is itself; everything else is numbered in order 1, 2, 3... */
export function numbers(els: ArenaEl[]): string[] {
  let n = 0;
  return els.map((e) => (e.type === "start" ? "Start" : e.type === "letter" ? (e.label ?? "") : e.label?.trim() || String(++n)));
}

/** What one item is called: "Barrel 2", "Letter A", "Start/finish line". */
export function elName(els: ArenaEl[], id: string): string {
  const i = els.findIndex((e) => e.id === id), e = els[i];
  if (!e) return "";
  return e.type === "start" ? EL_NAMES.start : `${EL_NAMES[e.type]} ${numbers(els)[i] ?? ""}`.trim();
}

/** Moves an item one place earlier or later in the course, stepping over letters. */
export function moveInCourse(els: ArenaEl[], id: string, dir: -1 | 1): ArenaEl[] {
  const course = els.filter(inCourse), at = course.findIndex((e) => e.id === id);
  const a = course[at], b = course[at + dir];
  if (!a || !b) return els;
  return els.map((e) => (e.id === a.id ? b : e.id === b.id ? a : e));
}

/** Each leg of the course in order: distance (in the layout unit) and strides. */
export function legs(l: Pick<Layout, "elements" | "stride" | "unit">): Leg[] {
  const no = numbers(l.elements);
  const course = l.elements.map((el, i) => ({ el, no: no[i] ?? "" })).filter((x) => inCourse(x.el));
  const out: Leg[] = [];
  for (let i = 1; i < course.length; i++) {
    const a = need(course[i - 1], "course[i - 1]"), b = need(course[i], "course[i]");
    const d = dist(a.el, b.el);
    out.push({ from: a.el, to: b.el, fromNo: a.no, toNo: b.no, distance: round1(d), strides: strideCount(d, l.stride, a.el.type, b.el.type, l.unit) });
  }
  return out;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Keep an element's centre inside the arena. */
export function clampEl(e: ArenaEl, l: Pick<Layout, "width" | "length">): ArenaEl {
  return { ...e, x: round1(clamp(e.x, 0, l.width)), y: round1(clamp(e.y, 0, l.length)), rot: ((Math.round(e.rot) % FULL_TURN) + FULL_TURN) % FULL_TURN };
}

/** Switch a layout between feet and metres, keeping everything in the same place. */
export function convertLayout(l: Layout, to: LengthUnit): Layout {
  if (l.unit === to) return l;
  const f = to === "m" ? ftToM(1) : mToFt(1);
  return {
    ...l, unit: to, width: round1(l.width * f), length: round1(l.length * f), stride: round1(l.stride * f),
    elements: l.elements.map((e) => ({ ...e, x: round1(e.x * f), y: round1(e.y * f) })),
  };
}

const BASE = 36;
let seq = 0;
export const newId = () => `e${Date.now().toString(BASE)}${(seq++).toString(BASE)}`;

/** The table's own limits (arena_layouts). */
export const MOST = { elements: 200, label: 12, id: 40, name: 80 };
export const SIDE_LIMITS = { min: 10, max: 2000 };
export const STRIDE_LIMITS = { min: 1, max: 50 };

/** Is this a usable set of elements from storage? Drops anything malformed. */
export function cleanElements(raw: unknown, l: Pick<Layout, "width" | "length">): ArenaEl[] {
  if (!Array.isArray(raw)) return [];
  const out: ArenaEl[] = [];
  for (const r of raw.slice(0, MOST.elements)) {
    if (!r || typeof r !== "object") continue;
    const e = r as Record<string, unknown>;
    if (!EL_TYPES.includes(e.type as ElType)) continue;
    const xs = [e.x, e.y, e.rot ?? 0].map(Number);
    if (xs.some((n) => !Number.isFinite(n))) continue;
    const label = typeof e.label === "string" && e.label.trim() ? e.label.trim().slice(0, MOST.label) : undefined;
    out.push(clampEl({ id: typeof e.id === "string" && e.id ? e.id.slice(0, MOST.id) : newId(), type: e.type as ElType, x: (xs[0] ?? 0), y: (xs[1] ?? 0), rot: (xs[2] ?? 0), ...(label ? { label } : {}) }, l));
  }
  return out;
}
