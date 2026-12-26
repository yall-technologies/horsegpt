// A plain drawing of a riding arena laid out tall, with the letters around it and numbered spots joined by a line.
import type { MouseEvent } from "react";
import type { ProgramItem } from "../data/together";
import { arenaLabel, clampSpot, spots } from "../domain/program";

const PAD = 14;
const WIDE = 100;
const TALL = 200;
const VIEW_WIDE = WIDE + PAD + PAD;
const VIEW_TALL = TALL + PAD + PAD;
const DOT = 6;
const LETTER_GAP = 7;
const RAIL_GAP = 3;
const LOW = 0.83;
const MID = 0.5;
const HIGH = 0.17;

const left = PAD - LETTER_GAP;
const right = PAD + WIDE + LETTER_GAP;
const LETTER_SPOTS: [string, number, number][] = [
  ["A", PAD + WIDE * MID, PAD + TALL + LETTER_GAP], ["C", PAD + WIDE * MID, PAD - LETTER_GAP],
  ["K", left, PAD + TALL * LOW], ["E", left, PAD + TALL * MID], ["H", left, PAD + TALL * HIGH],
  ["F", right, PAD + TALL * LOW], ["B", right, PAD + TALL * MID], ["M", right, PAD + TALL * HIGH],
];

/** With onPick, a tap on the drawing gives the spot as x and y from 0 to 100, counted from the top left. */
export function ArenaDrawing({ items, onPick }: { items: Partial<ProgramItem>[]; onPick?: (x: number, y: number) => void }) {
  const dots = spots(items).map((s) => ({ n: s.n, cx: PAD + (s.x / 100) * WIDE, cy: PAD + (s.y / 100) * TALL }));
  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!onPick || !box.width || !box.height) return;
    const x = ((e.clientX - box.left) / box.width) * VIEW_WIDE - PAD;
    const y = ((e.clientY - box.top) / box.height) * VIEW_TALL - PAD;
    onPick(clampSpot((x / WIDE) * 100), clampSpot((y / TALL) * 100));
  };
  return (
    <svg viewBox={`0 0 ${VIEW_WIDE} ${VIEW_TALL}`} role="img" aria-label={arenaLabel(items)} onClick={onPick ? pick : undefined}
      className={onPick ? "mx-auto h-auto w-full max-w-[260px] cursor-crosshair text-ink" : "mx-auto h-auto w-full max-w-[220px] text-ink"}>
      <rect x={PAD} y={PAD} width={WIDE} height={TALL} className="fill-side stroke-current" strokeWidth={1} />
      <rect x={PAD + RAIL_GAP} y={PAD + RAIL_GAP} width={WIDE - RAIL_GAP - RAIL_GAP} height={TALL - RAIL_GAP - RAIL_GAP} fill="none" className="stroke-line" strokeWidth={1} />
      {LETTER_SPOTS.map(([letter, x, y]) => (
        <text key={letter} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={8} fontWeight={700} fill="currentColor">{letter}</text>
      ))}
      {dots.length > 1 && <polyline points={dots.map((d) => `${d.cx},${d.cy}`).join(" ")} fill="none" className="stroke-teal" strokeWidth={1} />}
      {dots.map((d) => (
        <g key={d.n}>
          <circle cx={d.cx} cy={d.cy} r={DOT} className="fill-teal" />
          <text x={d.cx} y={d.cy} textAnchor="middle" dominantBaseline="central" fontSize={7} fontWeight={700} className="fill-white">{d.n}</text>
        </g>
      ))}
    </svg>
  );
}
