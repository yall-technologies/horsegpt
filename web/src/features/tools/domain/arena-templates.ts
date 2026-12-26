// Arena templates: a cloverleaf, pole bending, a jump course and the two dressage arenas. Our own drawings from the published distances;
// every distance can be changed in the designer.
import { arenaLength, arenaLetters, type ArenaSize } from "./dressage.ts";
import { clampEl, fromFt, round1, type ArenaEl, type Layout, type LengthUnit } from "./arena.ts";

const STRIDE_FT = 12;
const byName = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export type CloverleafOpts = {
  unit?: LengthUnit; width?: number; length?: number;
  startToFirst?: number; firstToSecond?: number; toThird?: number; startFromFence?: number;
};
/** WPRA rulebook 2025, 12.11.1: 60 ft from the score line, 90 ft between barrels 1 and 2, 105 ft to barrel 3; 70 ft to stop. */
export const CLOVERLEAF_FT = { width: 150, length: 250, startToFirst: 60, firstToSecond: 90, toThird: 105, startFromFence: 70 };

export function cloverleaf(o: CloverleafOpts = {}): Layout {
  const { unit = "ft", ...own } = o;
  const standard = Object.fromEntries(Object.entries(CLOVERLEAF_FT).map(([k, v]) => [k, round1(fromFt(v, unit))])) as typeof CLOVERLEAF_FT;
  const d = { ...standard, ...byName(own) } as typeof CLOVERLEAF_FT;
  const cx = d.width / 2, half = d.firstToSecond / 2;
  const startY = d.length - d.startFromFence;
  const firstY = startY - d.startToFirst;
  const thirdY = firstY - Math.sqrt(Math.max(0, d.toThird * d.toThird - half * half));
  const barrel = (id: string, x: number, y: number): ArenaEl => ({ id, type: "barrel", x: round1(x), y: round1(y), rot: 0 });
  return {
    name: "Cloverleaf barrel pattern", kind: "barrels", unit, width: d.width, length: d.length, stride: round1(fromFt(STRIDE_FT, unit)),
    elements: [{ id: "start", type: "start", x: cx, y: startY, rot: 0 }, barrel("b1", cx + half, firstY), barrel("b2", cx - half, firstY), barrel("b3", cx, thirdY)],
  };
}

/** Pole bending: six poles 21 ft apart, the first 21 ft from the line (AQHA and 4-H rules). */
const POLES_FT = { width: 100, length: 250, count: 6, apart: 21, startFromFence: 70 };
export function poleBending(unit: LengthUnit = "ft"): Layout {
  const f = (v: number) => round1(fromFt(v, unit));
  const x = f(POLES_FT.width) / 2;
  const startFt = POLES_FT.length - POLES_FT.startFromFence;
  return {
    name: "Pole bending", kind: "poles", unit, width: f(POLES_FT.width), length: f(POLES_FT.length), stride: f(STRIDE_FT),
    elements: [
      { id: "start", type: "start", x, y: f(startFt), rot: 0 },
      ...Array.from({ length: POLES_FT.count }, (_, i): ArenaEl => ({ id: `p${i + 1}`, type: "upright", x, y: f(startFt - POLES_FT.apart * (i + 1)), rot: 0 })),
    ],
  };
}

const COURSE_FT = { width: 120, length: 240 };
/** Eight fences: two outside lines (five strides, then four), a diagonal and singles. across is a share of the width. */
const FENCES: { type: "jump" | "oxer"; across: number; downFt: number; rot: number }[] = [
  { type: "jump", across: 0.15, downFt: 60, rot: 0 }, { type: "jump", across: 0.15, downFt: 132, rot: 0 },
  { type: "oxer", across: 0.5, downFt: 200, rot: 90 }, { type: "jump", across: 0.85, downFt: 150, rot: 0 },
  { type: "oxer", across: 0.85, downFt: 90, rot: 0 }, { type: "jump", across: 0.5, downFt: 40, rot: 90 },
  { type: "jump", across: 0.35, downFt: 95, rot: 145 }, { type: "oxer", across: 0.62, downFt: 150, rot: 145 },
];
export function jumpCourse(o: { unit?: LengthUnit; width?: number; length?: number } = {}): Layout {
  const { unit = "ft" } = o;
  const f = (v: number) => round1(fromFt(v, unit));
  const width = o.width ?? f(COURSE_FT.width), length = o.length ?? f(COURSE_FT.length);
  return {
    name: "Jump course", kind: "jumps", unit, width, length, stride: f(STRIDE_FT),
    elements: FENCES.map((e, i) => clampEl({ id: `j${i + 1}`, type: e.type, x: round1(width * e.across), y: f(e.downFt), rot: e.rot }, { width, length })),
  };
}

const DRESSAGE_WIDTH_M = 20;
const DRESSAGE_STRIDE_M = 3.7;
const ON_THE_FENCE = "AKVESHCMRBPF";
/** A dressage arena in metres with its letters round the outside, A at the bottom. */
export function dressageArena(size: ArenaSize): Layout {
  const length = arenaLength(size);
  const letters = Object.entries(arenaLetters(size)).filter(([k]) => ON_THE_FENCE.includes(k));
  return {
    name: size === "20x60" ? "Dressage arena 20 × 60 m" : "Dressage arena 20 × 40 m", kind: "custom", unit: "m", width: DRESSAGE_WIDTH_M, length, stride: DRESSAGE_STRIDE_M,
    elements: letters.map(([k, p]): ArenaEl => ({ id: `l${k}`, type: "letter", label: k, x: p.x, y: length - p.y, rot: 0 })),
  };
}

const BLANK_FT = { width: 120, length: 240 };
const BLANK_M = { width: 40, length: 80, stride: 3.7 };
export const blankArena = (unit: LengthUnit): Layout => ({
  name: "My arena", kind: "custom", unit, elements: [], stride: STRIDE_FT, ...BLANK_FT, ...(unit === "m" ? BLANK_M : {}),
});

export const TEMPLATES = [
  { value: "barrels", label: "Cloverleaf barrels", hint: "60, 90 and 105 ft; change any of them" },
  { value: "poles", label: "Pole bending", hint: "Six poles, 21 ft apart" },
  { value: "jumps", label: "Jump course", hint: "8 fences with related lines" },
  { value: "dressage40", label: "Dressage 20 × 40 m", hint: "Small arena with its letters" },
  { value: "dressage60", label: "Dressage 20 × 60 m", hint: "Standard arena with its letters" },
  { value: "blank", label: "Blank arena", hint: "Add your own barrels, poles, cones and jumps" },
] as const;
export function fromTemplate(value: string, unit: LengthUnit): Layout {
  switch (value) {
    case "barrels": return cloverleaf({ unit });
    case "poles": return poleBending(unit);
    case "jumps": return jumpCourse({ unit });
    case "dressage40": return dressageArena("20x40");
    case "dressage60": return dressageArena("20x60");
    default: return blankArena(unit);
  }
}
