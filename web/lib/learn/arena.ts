// Arenas, markers and the path for the pattern player. Units are meters; the SVG draws 10 px per meter.
// Dressage letters follow the standard 20x40 and 20x60 layouts. The western arena uses numbered cones we place.

export type ArenaKind = "dressage-20x40" | "dressage-20x60" | "western";
export const ARENAS: { kind: ArenaKind; label: string }[] = [
  { kind: "dressage-20x40", label: "Dressage arena 20 x 40 m" },
  { kind: "dressage-20x60", label: "Dressage arena 20 x 60 m" },
  { kind: "western", label: "Western pattern arena (cones)" },
];
export const isArena = (s: unknown): s is ArenaKind => ARENAS.some((a) => a.kind === s);

export const GAITS = ["halt", "walk", "trot", "jog", "canter", "lope", "gallop", "back", "stop", "turn", "spin"] as const;
export type Gait = (typeof GAITS)[number];
export const isGait = (s: unknown): s is Gait => typeof s === "string" && (GAITS as readonly string[]).includes(s);

export type Step = { at: string; gait: Gait; movement: string };
export type Point = { x: number; y: number };
export type Marker = Point & { name: string; edge: boolean };

/** Width x length in meters. A (entry) is at the bottom (y = length), C at the top (y = 0). */
export function arenaSize(kind: ArenaKind): { w: number; h: number } {
  return kind === "dressage-20x40" ? { w: 20, h: 40 } : kind === "dressage-20x60" ? { w: 20, h: 60 } : { w: 30, h: 50 };
}

export function markers(kind: ArenaKind): Marker[] {
  const { w, h } = arenaSize(kind);
  const m = (name: string, x: number, y: number, edge = true): Marker => ({ name, x, y, edge });
  if (kind === "dressage-20x40") {
    return [m("A", w / 2, h), m("K", 0, h - 6), m("E", 0, h / 2), m("H", 0, 6), m("C", w / 2, 0), m("M", w, 6), m("B", w, h / 2), m("F", w, h - 6),
      m("D", w / 2, h - 6, false), m("X", w / 2, h / 2, false), m("G", w / 2, 6, false)];
  }
  if (kind === "dressage-20x60") {
    return [m("A", w / 2, h), m("K", 0, h - 6), m("V", 0, h - 18), m("E", 0, h / 2), m("S", 0, 18), m("H", 0, 6), m("C", w / 2, 0),
      m("M", w, 6), m("R", w, 18), m("B", w, h / 2), m("P", w, h - 18), m("F", w, h - 6),
      m("D", w / 2, h - 6, false), m("L", w / 2, h - 18, false), m("X", w / 2, h / 2, false), m("I", w / 2, 18, false), m("G", w / 2, 6, false)];
  }
  return [m("start", 4, h - 4, false), m("C1", 8, h - 14, false), m("C2", w - 8, h - 22, false), m("C3", 8, 22, false), m("C4", w - 8, 12, false),
    m("C5", w / 2, h / 2, false), m("end", w / 2, 4, false)];
}

export function markerNames(kind: ArenaKind): string[] {
  return markers(kind).map((m) => m.name);
}

/** A marker by name (case-insensitive). Unknown names fall back to the center, so a typo never breaks the player. */
export function pointFor(kind: ArenaKind, at: string): Point {
  const hit = markers(kind).find((m) => m.name.toLowerCase() === at.trim().toLowerCase());
  if (hit) return { x: hit.x, y: hit.y };
  const { w, h } = arenaSize(kind);
  return { x: w / 2, y: h / 2 };
}

/** A circle (or volte) ridden from point p: "circle right 20 meters", "10 m circle left". Null when the step isn't a circle. */
export function circleFor(kind: ArenaKind, p: Point, movement: string): Point[] | null {
  const m = /\b(circle|volte)\b/i.exec(movement);
  if (!m) return null;
  const { w, h } = arenaSize(kind);
  const size = Number(/(\d{1,2})\s*(m\b|meters?|metres?)/i.exec(movement)?.[1] ?? (kind === "western" ? 8 : m[1].toLowerCase() === "volte" ? 10 : 20));
  const r = Math.max(2, Math.min(size, w) / 2);
  const left = /\bleft\b/i.test(movement);
  // Toward the middle of the arena from the wall the letter is on; from the center line, toward the turning side.
  const n = p.x <= 0.01 ? { x: 1, y: 0 } : p.x >= w - 0.01 ? { x: -1, y: 0 } : p.y <= 0.01 ? { x: 0, y: 1 } : p.y >= h - 0.01 ? { x: 0, y: -1 }
    : { x: left ? -1 : 1, y: 0 };
  const c = { x: p.x + n.x * r, y: p.y + n.y * r };
  const a0 = Math.atan2(p.y - c.y, p.x - c.x);
  const dir = left ? -1 : 1; // y points down on screen, so +angle turns clockwise: to the right
  const out: Point[] = [];
  for (let i = 1; i <= 24; i++) {
    const a = a0 + dir * (i / 24) * Math.PI * 2;
    out.push({ x: +(c.x + r * Math.cos(a)).toFixed(3), y: +(c.y + r * Math.sin(a)).toFixed(3) });
  }
  return out;
}

/** The ride: the whole line, and the stretch ridden in each step (from where the last step ended to its letter, and any circle there).
 * Dressage starts outside the arena at A; western starts at the first step. */
export function ride(kind: ArenaKind, steps: Step[]): { points: Point[]; legs: Point[][] } {
  const { w, h } = arenaSize(kind);
  let at: Point | null = kind === "western" ? null : { x: w / 2, y: h + 4 };
  const points: Point[] = at ? [at] : [];
  const legs: Point[][] = [];
  for (const s of steps) {
    const p = pointFor(kind, s.at);
    const leg: Point[] = at ? [at, p] : [p];
    const loop = circleFor(kind, p, s.movement);
    if (loop) leg.push(...loop);
    legs.push(leg);
    points.push(...leg.slice(at ? 1 : 0));
    at = leg[leg.length - 1];
  }
  return { points, legs };
}

export function pathPoints(kind: ArenaKind, steps: Step[]): Point[] {
  return ride(kind, steps).points;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function lineLength(pts: Point[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i]);
  return n;
}
/** The point a fraction f (0..1) of the way along a line. */
export function pointAlong(pts: Point[], f: number): Point {
  if (!pts.length) return { x: 0, y: 0 };
  let left = lineLength(pts) * Math.max(0, Math.min(1, f));
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (left <= d && d > 0) return { x: pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * left) / d, y: pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * left) / d };
    left -= d;
  }
  return pts[pts.length - 1];
}

/** SVG path data, in pixels (10 px per meter, plus a margin for letters). */
export const PX = 10;
export const MARGIN = 26;
export function toPx(p: Point): Point {
  return { x: MARGIN + p.x * PX, y: MARGIN + p.y * PX };
}
export function pathD(points: Point[]): string {
  return points.map((p, i) => { const q = toPx(p); return `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }).join(" ");
}

/** What the caller says for a step: "At B, trot. Circle right 20 meters." */
export function callFor(step: Step, kind: ArenaKind): string {
  const where = kind === "western"
    ? step.at === "start" ? "At the start" : step.at === "end" ? "At the finish" : `At cone ${step.at.replace(/^C/i, "")}`
    : `At ${step.at.toUpperCase()}`;
  const move = step.movement.trim().replace(/\.$/, "");
  return `${where}, ${step.gait}. ${move}.`;
}

/** Cleans steps from a form or the database: known gait, short text, at most 60 steps. */
export function cleanSteps(input: unknown, kind: ArenaKind): Step[] {
  if (!Array.isArray(input)) return [];
  const names = new Set(markerNames(kind).map((n) => n.toLowerCase()));
  const out: Step[] = [];
  for (const raw of input.slice(0, 60)) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const at = String(r.at ?? "").trim().slice(0, 10);
    const gait = String(r.gait ?? "").trim().toLowerCase();
    const movement = String(r.movement ?? "").trim().replace(/\s+/g, " ").slice(0, 200);
    if (!at || !names.has(at.toLowerCase()) || !isGait(gait)) continue;
    const canon = markerNames(kind).find((n) => n.toLowerCase() === at.toLowerCase())!;
    out.push({ at: canon, gait, movement: movement || gait });
  }
  return out;
}
