import { need } from "@core/data/need";
import { arenaLength, arenaLetters, resolvePath, type PracticeTest } from "../domain/dressage";

// The arena drawing for one movement: A at the bottom, C at the top. Letters are drawn last so the track never hides one. Sizes are in metres of arena.
const PAD = 3;
const WIDE = 20;
const RAD = 180;
const LETTER = { side: 1.6, below: 2, above: 1.2, middle: 0.6, beside: 1, size: 1.8, dot: 0.35, halo: 0.4 };
const LINE = { edge: 0.25, done: 0.35, now: 0.6, start: 0.8 };
const SIZES = { "20x40": "20 by 40", "20x60": "20 by 60" };

export function DressageArena({ test, index, showAll }: { test: PracticeTest; index: number; showAll?: boolean }) {
  const len = arenaLength(test.arena);
  const tx = (x: number) => x + PAD, ty = (y: number) => len - y + PAD;
  const m = need(test.movements[index], "test.movements[index]");
  const pts = resolvePath(m, test.arena);
  const line = (p: { x: number; y: number }[]) => p.map((q) => `${tx(q.x)},${ty(q.y)}`).join(" ");
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  const ang = prev && last ? Math.atan2(ty(last.y) - ty(prev.y), tx(last.x) - tx(prev.x)) : 0;
  return (
    <svg viewBox={`0 0 ${WIDE + PAD * 2} ${len + PAD * 2}`} className="mx-auto h-auto max-h-[62vh] w-full max-w-[360px]" role="img" data-testid="dressage-arena"
      aria-label={`${SIZES[test.arena]} metre arena. Movement ${m.n}: ${m.at}, ${m.text}`}>
      <rect x={PAD} y={PAD} width={WIDE} height={len} fill="#F8F4EA" stroke="#14201F" strokeWidth={LINE.edge} />
      {showAll && test.movements.slice(0, index).map((pm) => (
        <polyline key={pm.n} points={line(resolvePath(pm, test.arena))} fill="none" stroke="#C9BFA8" strokeWidth={LINE.done} strokeLinejoin="round" />
      ))}
      <polyline points={line(pts)} fill="none" stroke="#095751" strokeWidth={LINE.now} strokeLinejoin="round" strokeLinecap="round" />
      {pts[0] && <circle cx={tx(pts[0].x)} cy={ty(pts[0].y)} r={LINE.start} fill="#095751" />}
      {last && prev && <polygon points="0,-1 2,0 0,1" fill="#095751" transform={`translate(${tx(last.x)} ${ty(last.y)}) rotate(${(ang * RAD) / Math.PI})`} />}
      {Object.entries(arenaLetters(test.arena)).map(([k, p]) => {
        const onSide = p.x === 0 || p.x === WIDE || p.y === 0 || p.y === len;
        const x = !onSide ? tx(p.x) + LETTER.beside : p.x === 0 ? tx(p.x) - LETTER.side : p.x === WIDE ? tx(p.x) + LETTER.side : tx(p.x);
        const y = !onSide ? ty(p.y) + LETTER.middle : p.y === 0 ? ty(p.y) + LETTER.below : p.y === len ? ty(p.y) - LETTER.above : ty(p.y) + LETTER.middle;
        return (
          <g key={k}>
            {!onSide && <circle cx={tx(p.x)} cy={ty(p.y)} r={LETTER.dot} fill="#45504E" />}
            <text x={x} y={y} fontSize={LETTER.size} fontWeight={700} textAnchor="middle" fill="#14201F" stroke="#F8F4EA" strokeWidth={LETTER.halo} paintOrder="stroke" data-no-translate>{k}</text>
          </g>
        );
      })}
    </svg>
  );
}
