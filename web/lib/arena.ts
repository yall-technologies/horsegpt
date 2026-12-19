import { need } from "../src/core/data/need.ts";
// Arena and course designer: elements, templates, distances and stride counts.
// Pure logic (no app imports; unit-tested in tests/unit/arena.test.mjs).
// Coordinates are in the layout's unit (feet or metres): x across the arena width, y down its length, (0,0) top-left.

export type ElType = "barrel" | "jump" | "oxer" | "pole" | "cone" | "start";
export type ArenaEl = { id: string; type: ElType; x: number; y: number; rot: number; label?: string };
export type LengthUnit = "ft" | "m";
export type Layout = { name: string; kind: "barrels" | "jumps" | "poles" | "custom"; unit: LengthUnit; width: number; length: number; stride: number; elements: ArenaEl[] };
export type Leg = { from: ArenaEl; to: ArenaEl; fromNo: string; toNo: string; distance: number; strides: number | null };

export const M_PER_FT = 0.3048;
export const EL_TYPES: ElType[] = ["barrel", "jump", "oxer", "pole", "cone", "start"];
export const EL_NAMES: Record<ElType, string> = { barrel: "Barrel", jump: "Jump", oxer: "Oxer (wide jump)", pole: "Ground pole", cone: "Cone", start: "Start/finish line" };

/** Size of each element in feet: [width across its line, depth]. */
export const EL_SIZE_FT: Record<ElType, [number, number]> = {
  barrel: [2, 2], cone: [1.2, 1.2], jump: [12, 1], oxer: [12, 4], pole: [12, 0.5], start: [24, 0.6],
};
export const elSize = (t: ElType, u: LengthUnit): [number, number] => {
  const [w, d] = EL_SIZE_FT[t];
  return u === "m" ? [w * M_PER_FT, d * M_PER_FT] : [w, d];
};

/** Take-off plus landing room for a jump, in feet (6 ft each side, the usual rule of thumb). */
export const JUMP_ROOM_FT = 12;
const isJump = (t: ElType) => t === "jump" || t === "oxer";

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Strides between two elements for a stride length. Between two jumps the take-off and landing room is taken off
 * first, so 60 ft between fences is 4 strides at 12 ft. Elsewhere it is the distance divided by the stride.
 */
export function strideCount(distance: number, stride: number, a: ElType, b: ElType, unit: LengthUnit = "ft"): number | null {
  if (!(stride > 0) || !(distance > 0)) return null;
  const room = isJump(a) && isJump(b) ? (unit === "m" ? JUMP_ROOM_FT * M_PER_FT : JUMP_ROOM_FT) : 0;
  return round1(Math.max(0, distance - room) / stride);
}

/** Course numbers: the start line is "Start"; everything else is numbered in order 1, 2, 3... */
export function numbers(els: ArenaEl[]): string[] {
  let n = 0;
  return els.map((e) => (e.type === "start" ? "Start" : e.label?.trim() || String(++n)));
}

/** Each leg of the course in order: distance (in the layout unit) and strides. */
export function legs(l: Pick<Layout, "elements" | "stride" | "unit">): Leg[] {
  const no = numbers(l.elements);
  const out: Leg[] = [];
  for (let i = 1; i < l.elements.length; i++) {
    const a = need(l.elements[i - 1], "l.elements[i - 1]"), b = need(l.elements[i], "l.elements[i]");
    const d = dist(a, b);
    out.push({ from: a, to: b, fromNo: (no[i - 1] ?? ""), toNo: (no[i] ?? ""), distance: round1(d), strides: strideCount(d, l.stride, a.type, b.type, l.unit) });
  }
  return out;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Keep an element's centre inside the arena. */
export function clampEl(e: ArenaEl, l: Pick<Layout, "width" | "length">): ArenaEl {
  return { ...e, x: round1(clamp(e.x, 0, l.width)), y: round1(clamp(e.y, 0, l.length)), rot: ((Math.round(e.rot) % 360) + 360) % 360 };
}

/** Switch a layout between feet and metres, keeping everything in the same place. */
export function convertLayout(l: Layout, to: LengthUnit): Layout {
  if (l.unit === to) return l;
  const f = to === "m" ? M_PER_FT : 1 / M_PER_FT;
  return {
    ...l, unit: to, width: round1(l.width * f), length: round1(l.length * f), stride: round1(l.stride * f),
    elements: l.elements.map((e) => ({ ...e, x: round1(e.x * f), y: round1(e.y * f) })),
  };
}

let seq = 0;
export const newId = () => `e${Date.now().toString(36)}${(seq++).toString(36)}`;

// ---------------------------------------------------------------------------
// Templates (our own; the cloverleaf distances are the common standard pattern sizes and can all be changed)
// ---------------------------------------------------------------------------
export type CloverleafOpts = {
  unit?: LengthUnit; width?: number; length?: number;
  startToFirst?: number; firstToSecond?: number; toThird?: number; startFromFence?: number;
};
export const CLOVERLEAF_DEFAULTS_FT = { width: 150, length: 250, startToFirst: 60, firstToSecond: 90, toThird: 105, startFromFence: 20 };

/** Standard cloverleaf barrel pattern. All distances are editable; checkBarrels says if the arena is too small. */
export function cloverleaf(o: CloverleafOpts = {}): Layout {
  const unit = o.unit ?? "ft";
  const k = unit === "m" ? M_PER_FT : 1;
  const d = { ...Object.fromEntries(Object.entries(CLOVERLEAF_DEFAULTS_FT).map(([key, v]) => [key, round1(v * k)])), ...stripUndef(o) } as Required<Omit<CloverleafOpts, "unit">>;
  const cx = d.width / 2;
  const startY = d.length - d.startFromFence;
  const half = d.firstToSecond / 2;
  const y12 = startY - d.startToFirst;
  const y3 = y12 - Math.sqrt(Math.max(0, d.toThird ** 2 - half ** 2));
  return {
    name: "Cloverleaf barrel pattern", kind: "barrels", unit, width: d.width, length: d.length, stride: round1(12 * k),
    elements: [
      { id: "start", type: "start", x: cx, y: startY, rot: 0 },
      { id: "b1", type: "barrel", x: round1(cx + half), y: round1(y12), rot: 0 },
      { id: "b2", type: "barrel", x: round1(cx - half), y: round1(y12), rot: 0 },
      { id: "b3", type: "barrel", x: round1(cx), y: round1(y3), rot: 0 },
    ],
  };
}
function stripUndef<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && k !== "unit")) as Partial<T>;
}

/** Plain-words problems with a barrel layout: barrels too close to the fence, or off the arena. */
export function checkBarrels(l: Layout): string[] {
  const k = l.unit === "m" ? M_PER_FT : 1;
  const u = l.unit;
  const side = round1(15 * k), back = round1(25 * k);
  const out: string[] = [];
  const bs = l.elements.filter((e) => e.type === "barrel");
  const no = numbers(l.elements);
  for (const b of bs) {
    const n = no[l.elements.indexOf(b)];
    const s = Math.min(b.x, l.width - b.x);
    if (s < side) out.push(`Barrel ${n} is ${round1(s)} ${u} from the side fence. Leave at least ${side} ${u}.`);
    if (b.y < back) out.push(`Barrel ${n} is ${round1(b.y)} ${u} from the back fence. Leave at least ${back} ${u}.`);
  }
  return out;
}

/** A simple 8-fence hunter-style course of our own: two outside lines, a diagonal and a single. */
export function jumpCourse(o: { unit?: LengthUnit; width?: number; length?: number } = {}): Layout {
  const unit = o.unit ?? "ft";
  const k = unit === "m" ? M_PER_FT : 1;
  const W = o.width ?? round1(120 * k), L = o.length ?? round1(240 * k);
  const fx = (v: number) => round1(v * k), x = (f: number) => round1(W * f);
  const els: ArenaEl[] = [
    { id: "j1", type: "jump", x: x(0.15), y: fx(60), rot: 90 },
    { id: "j2", type: "jump", x: x(0.15), y: fx(60 + 72), rot: 90 },      // 5 strides
    { id: "j3", type: "oxer", x: x(0.5), y: fx(40), rot: 0 },
    { id: "j4", type: "jump", x: x(0.85), y: fx(80), rot: 90 },
    { id: "j5", type: "oxer", x: x(0.85), y: fx(80 + 60), rot: 90 },       // 4 strides
    { id: "j6", type: "jump", x: x(0.5), y: fx(200), rot: 0 },
    { id: "j7", type: "jump", x: x(0.35), y: fx(150), rot: 45 },
    { id: "j8", type: "oxer", x: x(0.62), y: fx(110), rot: 45 },
  ];
  return { name: "Jump course", kind: "jumps", unit, width: W, length: L, stride: fx(12), elements: els.map((e) => clampEl(e, { width: W, length: L })) };
}

/** Is this a usable set of elements from storage? Drops anything malformed. */
export function cleanElements(raw: unknown, l: Pick<Layout, "width" | "length">): ArenaEl[] {
  if (!Array.isArray(raw)) return [];
  const out: ArenaEl[] = [];
  for (const r of raw.slice(0, 200)) {
    if (!r || typeof r !== "object") continue;
    const e = r as Record<string, unknown>;
    if (!EL_TYPES.includes(e.type as ElType)) continue;
    const xs = [e.x, e.y, e.rot ?? 0].map(Number);
    if (xs.some((n) => !Number.isFinite(n))) continue;
    const label = typeof e.label === "string" && e.label.trim() ? e.label.trim().slice(0, 12) : undefined;
    out.push(clampEl({ id: typeof e.id === "string" && e.id ? e.id.slice(0, 40) : newId(), type: e.type as ElType, x: (xs[0] ?? 0), y: (xs[1] ?? 0), rot: (xs[2] ?? 0), ...(label ? { label } : {}) }, l));
  }
  return out;
}
