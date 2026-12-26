// Dressage practice: arena letters and three ORIGINAL HorseGPT practice tests. Pure, unit-tested.
// These are NOT official USDF, USEF or FEI tests (those are copyrighted; buy them from usef.org / usdf.org).
// Arena letter placement is the standard layout (a fact, not a test): small arena 20 × 40 m with letters
// 6 m from the corners and every 14 m; large arena 20 × 60 m with letters 6 m from the corners and every 12 m.

export type Pt = { x: number; y: number };
export type ArenaSize = "20x40" | "20x60";

/** x across (0 = left side as you ride in at A, 20 = right side), y along (0 = A end, length = C end). */
export function arenaLetters(size: ArenaSize): Record<string, Pt> {
  if (size === "20x40") {
    return {
      A: { x: 10, y: 0 }, C: { x: 10, y: 40 }, X: { x: 10, y: 20 },
      K: { x: 0, y: 6 }, E: { x: 0, y: 20 }, H: { x: 0, y: 34 },
      F: { x: 20, y: 6 }, B: { x: 20, y: 20 }, M: { x: 20, y: 34 },
    };
  }
  return {
    A: { x: 10, y: 0 }, C: { x: 10, y: 60 },
    K: { x: 0, y: 6 }, V: { x: 0, y: 18 }, E: { x: 0, y: 30 }, S: { x: 0, y: 42 }, H: { x: 0, y: 54 },
    F: { x: 20, y: 6 }, P: { x: 20, y: 18 }, B: { x: 20, y: 30 }, R: { x: 20, y: 42 }, M: { x: 20, y: 54 },
    D: { x: 10, y: 6 }, L: { x: 10, y: 18 }, X: { x: 10, y: 30 }, I: { x: 10, y: 42 }, G: { x: 10, y: 54 },
  };
}
const ARENA_LENGTH_M: Record<ArenaSize, number> = { "20x40": 40, "20x60": 60 };
export const arenaLength = (size: ArenaSize) => ARENA_LENGTH_M[size];

/** Points around a circle (for drawing), starting at `from` and going round once. dir 1 = to the right. */
export function circlePath(center: Pt, from: Pt, dir: 1 | -1 = -1, steps = 24): Pt[] {
  const r = Math.hypot(from.x - center.x, from.y - center.y);
  const a0 = Math.atan2(from.y - center.y, from.x - center.x);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + dir * (i / steps) * 2 * Math.PI;
    return { x: round(center.x + r * Math.cos(a)), y: round(center.y + r * Math.sin(a)) };
  });
}
const round = (v: number) => Math.round(v * 100) / 100;

export type Gait = "walk" | "free walk" | "trot" | "canter" | "halt" | "jog" | "lope";
/** One movement. path: letters or points to draw through, in order. */
export type Movement = { n: number; at: string; text: string; gait: Gait; path: (string | Pt)[]; tip: string };
export type PracticeTest = { slug: string; title: string; level: string; arena: ArenaSize; about: string; movements: Movement[] };

// Small arena 20 m circles. Left rein = anticlockwise seen from above with A at the bottom (dir 1).
const circ = (c: Pt, from: Pt, rein: "left" | "right") => circlePath(c, from, rein === "left" ? 1 : -1);
const CIRCLE_A = (rein: "left" | "right") => circ({ x: 10, y: 10 }, { x: 10, y: 0 }, rein);
const CIRCLE_C = (rein: "left" | "right") => circ({ x: 10, y: 30 }, { x: 10, y: 40 }, rein);
const CIRCLE_B = (rein: "left" | "right") => circ({ x: 10, y: 20 }, { x: 20, y: 20 }, rein);
const CIRCLE_E = (rein: "left" | "right") => circ({ x: 10, y: 20 }, { x: 0, y: 20 }, rein);

export const PRACTICE_TESTS: PracticeTest[] = [
  {
    slug: "intro-walk-trot", title: "HorseGPT practice test: Intro walk-trot", level: "Beginner", arena: "20x40",
    about: "Walk and trot only. Straight lines, one big circle each way and a free walk. Good for a first test or a green horse.",
    movements: [
      { n: 1, at: "A – X", text: "Enter in working trot. At X, halt and salute. Proceed in working trot.", gait: "trot", path: ["A", "X"], tip: "Look up at C as you turn in; keep the horse between both legs so the line stays straight." },
      { n: 2, at: "C", text: "Track left.", gait: "trot", path: ["X", "C", "H"], tip: "Start the turn a few steps before C so you don't run into the fence." },
      { n: 3, at: "H – E – K", text: "Working trot along the long side.", gait: "trot", path: ["H", "E", "K"], tip: "Ride deep into the corners: they help balance." },
      { n: 4, at: "A", text: "Circle left 20 metres in working trot.", gait: "trot", path: ["K", "A", ...CIRCLE_A("left")], tip: "A 20 m circle touches the long sides between the corner letters and X." },
      { n: 5, at: "F – X – H", text: "Change the rein across the diagonal in working trot.", gait: "trot", path: ["A", "F", "X", "H"], tip: "Aim at the letter, not the corner. Keep the same rhythm all the way across." },
      { n: 6, at: "C", text: "Circle right 20 metres in working trot.", gait: "trot", path: ["H", "C", ...CIRCLE_C("right")], tip: "Bend through the body, not just the neck." },
      { n: 7, at: "C – M", text: "Working trot. At M, transition to medium walk.", gait: "walk", path: ["C", "M"], tip: "Prepare with a half-halt a few strides before M." },
      { n: 8, at: "M – X – K", text: "Free walk on a long rein across the diagonal. Shorten the reins before K.", gait: "free walk", path: ["M", "X", "K"], tip: "Let the horse stretch forward and down. Pick the reins up smoothly before K." },
      { n: 9, at: "K – A", text: "Medium walk. At A, working trot.", gait: "walk", path: ["K", "A"], tip: "Keep the walk marching; ask for trot as your knee passes A." },
      { n: 10, at: "A – X", text: "Down the centre line. At X, halt and salute. Leave the arena at a free walk.", gait: "halt", path: ["A", "X"], tip: "Halt square, count to three, then salute." },
    ],
  },
  {
    slug: "training-canter-basics", title: "HorseGPT practice test: Training canter basics", level: "Early training", arena: "20x40",
    about: "Adds canter on a circle each way, and trot-canter-trot transitions. Practise the transitions at a letter, not 'somewhere near it'.",
    movements: [
      { n: 1, at: "A – X", text: "Enter in working trot. At X, halt and salute. Proceed in working trot.", gait: "trot", path: ["A", "X"], tip: "Straight first, then halt." },
      { n: 2, at: "C", text: "Track right.", gait: "trot", path: ["X", "C", "M"], tip: "Prepare the bend before C." },
      { n: 3, at: "B", text: "Circle right 20 metres in working trot.", gait: "trot", path: ["M", "B", ...CIRCLE_B("right")], tip: "Same size all the way round: four points, touching B, X side and back." },
      { n: 4, at: "F – A", text: "Between F and A, working canter right lead.", gait: "canter", path: ["B", "F", "A"], tip: "Sit, outside leg back, ask in the corner where it's easier to get the right lead." },
      { n: 5, at: "A", text: "Circle right 20 metres in working canter.", gait: "canter", path: ["F", "A", ...CIRCLE_A("right")], tip: "Keep the rhythm the same speed all the way round." },
      { n: 6, at: "K – E", text: "Working canter to E. Between E and H, working trot.", gait: "trot", path: ["A", "K", "E", "H", "C", "M"], tip: "Ride the downward transition forward, not by pulling." },
      { n: 7, at: "M – X – K", text: "Change the rein in working trot.", gait: "trot", path: ["M", "X", "K"], tip: "Change the bend over X." },
      { n: 8, at: "K – A", text: "Between K and A, working canter left lead.", gait: "canter", path: ["K", "A"], tip: "New inside leg, new outside leg. Use the corner." },
      { n: 9, at: "A", text: "Circle left 20 metres in working canter.", gait: "canter", path: ["A", ...CIRCLE_A("left")], tip: "Look round the circle a quarter ahead." },
      { n: 10, at: "F – B – C", text: "Working canter to B. At B, working trot. At C, medium walk.", gait: "walk", path: ["A", "F", "B", "M", "C"], tip: "Two transitions: plan both before you reach B." },
      { n: 11, at: "H – X – F", text: "Free walk on a long rein from H to F.", gait: "free walk", path: ["C", "H", "X", "F"], tip: "Let the horse stretch; keep the line straight." },
      { n: 12, at: "A – X", text: "Working trot at A, down the centre line. Halt at X and salute.", gait: "halt", path: ["F", "A", "X"], tip: "Finish with a smile." },
    ],
  },
  {
    slug: "western-dressage-style-basic", title: "HorseGPT practice test: Western dressage style basic", level: "Beginner (western)", arena: "20x40",
    about: "Walk and jog with a free walk, in the western dressage style. One hand on the reins is fine. Not an official Western Dressage Association test.",
    movements: [
      { n: 1, at: "A – X", text: "Enter at a working walk. At X, halt and salute. Proceed in working walk.", gait: "walk", path: ["A", "X"], tip: "A quiet, forward walk; keep a light, even contact or a soft drape." },
      { n: 2, at: "C", text: "Track left. At H, working jog.", gait: "jog", path: ["X", "C", "H"], tip: "Ask for the jog as your knee passes H." },
      { n: 3, at: "E", text: "Circle left 20 metres in working jog.", gait: "jog", path: ["H", "E", ...CIRCLE_E("left")], tip: "Even bend, steady rhythm." },
      { n: 4, at: "F – X – H", text: "Working jog round the end, then change the rein across the diagonal from F to H.", gait: "jog", path: ["E", "K", "A", "F", "X", "H"], tip: "Straight on the diagonal; change the bend near H." },
      { n: 5, at: "B", text: "Circle right 20 metres in working jog.", gait: "jog", path: ["H", "C", "M", "B", ...CIRCLE_B("right")], tip: "Ride the same size circle as the left one." },
      { n: 6, at: "F – A", text: "Between F and A, working walk.", gait: "walk", path: ["B", "F", "A"], tip: "Prepare with your seat before the transition." },
      { n: 7, at: "K – X – M", text: "Free walk from K across the diagonal to M.", gait: "free walk", path: ["A", "K", "X", "M"], tip: "Let the horse stretch over its back." },
      { n: 8, at: "M – C", text: "Working walk. At C, working jog.", gait: "jog", path: ["M", "C", "H"], tip: "Shorten the reins smoothly before C." },
      { n: 9, at: "H – E – K – A", text: "Working jog along the long side and round the end.", gait: "jog", path: ["H", "E", "K", "A"], tip: "Keep the jog the same speed on straight lines and corners." },
      { n: 10, at: "A – X", text: "Down the centre line. At X, halt and salute.", gait: "halt", path: ["A", "X"], tip: "Halt straight and square." },
    ],
  },
];
export const testBySlug = (slug: string) => PRACTICE_TESTS.find((t) => t.slug === slug) ?? null;

/** Resolves a movement's path into points. Unknown letters are skipped. */
export function resolvePath(m: Movement, size: ArenaSize): Pt[] {
  const L = arenaLetters(size);
  return m.path.map((p) => (typeof p === "string" ? L[p] : p)).filter((p): p is Pt => Boolean(p));
}
/** What the caller says for a movement. */
export const callText = (m: Movement) => `Movement ${m.n}. ${m.at.replace(/–/g, "to")}. ${m.text}`;
