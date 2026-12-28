// What a coach draws over a paused frame. Every point is a share (0 to 1) of the picture's width and height.
const STROKES_MOST = 40, POINTS_MOST = 300, THOUSANDTHS = 1000;
export const DRAW_TOOLS = ["pen", "arrow", "line", "angle", "circle"] as const;
export type DrawTool = (typeof DRAW_TOOLS)[number];
/** How many points a finished mark keeps: a line has two ends, an angle a corner in the middle, a circle its middle and its edge. */
const KEEPS: Record<DrawTool, number | null> = { pen: null, arrow: 2, line: 2, circle: 2, angle: 3 };
export type Stroke = { t: DrawTool; pts: [number, number][] };
export type Drawing = { strokes: Stroke[] };
export type Comment = {
  id: string; parentId: string | null; atMs: number; body: string; drawing: Drawing | null; voicePath: string | null; voiceMs: number | null;
  authorName: string; mine: boolean; byRider: boolean; byCoach: boolean; createdAt: string;
};

export function parseDrawing(raw: string): Drawing | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { strokes?: unknown };
    if (!Array.isArray(d.strokes)) return null;
    const strokes: Stroke[] = [];
    for (const s of d.strokes.slice(0, STROKES_MOST) as { t?: unknown; pts?: unknown }[]) {
      const tool = DRAW_TOOLS.find((t) => t === s.t);
      if (!tool || !Array.isArray(s.pts)) continue;
      const pts = (s.pts as unknown[]).slice(0, POINTS_MOST)
        .filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && n >= 0 && n <= 1))
        .map(([x, y]) => [Math.round(x * THOUSANDTHS) / THOUSANDTHS, Math.round(y * THOUSANDTHS) / THOUSANDTHS] as [number, number]);
      const first = pts[0], last = pts[pts.length - 1];
      const keeps = KEEPS[tool];
      if (pts.length < (keeps ?? 2) || !first || !last) continue;
      strokes.push({ t: tool, pts: keeps === 2 ? [first, last] : keeps ? pts.slice(0, keeps) : pts });
    }
    return strokes.length ? { strokes } : null;
  } catch {
    return null;
  }
}

const HALF_TURN = 180;
/** The angle in degrees at the middle point of three, as it looks on the picture. aspect = the picture's width over its height. */
export function degreesAt([a, corner, b]: [number, number][], aspect: number): number | null {
  if (!a || !corner || !b) return null;
  const ray = (p: [number, number]) => Math.atan2(p[1] - corner[1], (p[0] - corner[0]) * aspect);
  const d = Math.abs(ray(a) - ray(b)) * (HALF_TURN / Math.PI);
  return Math.round(d > HALF_TURN ? HALF_TURN * 2 - d : d);
}

const unit = (n: number) => Math.min(1, Math.max(0, n));
/** Where on the picture a tap landed. box is the picture as it shows on screen (zoomed and moved); a flipped picture is turned back. */
export function toPicture(clientX: number, clientY: number, box: { left: number; top: number; width: number; height: number }, mirrored: boolean): [number, number] {
  const x = unit((clientX - box.left) / (box.width || 1));
  return [mirrored ? 1 - x : x, unit((clientY - box.top) / (box.height || 1))];
}

/** How far a zoomed picture may be moved before its edge shows, as a share of the frame. */
export function clampPan(pan: { x: number; y: number }, zoom: number): { x: number; y: number } {
  const most = Math.max(0, zoom - 1) / 2;
  const keep = (n: number) => Math.min(most, Math.max(-most, n));
  return { x: keep(pan.x), y: keep(pan.y) };
}
