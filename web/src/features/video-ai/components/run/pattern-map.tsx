import type { LegRow } from "../../domain/scorecard";
import { legTone, patternDrawing, type LegTone } from "../../domain/pattern-map";
import type { PatternSize, TurnNumbers } from "../../domain/run-types";
import { againstBest } from "./against-best";

const LABEL_ABOVE = 6, LABEL_BELOW = 20;

const STROKE: Record<LegTone, string> = { lost: "stroke-error", gained: "stroke-teal", even: "stroke-muted", none: "stroke-muted" };

/** The arena from above, to the pattern's own size. A dashed leg lost time; the words below say the same. */
export function PatternMap({ size, rows, turns, turnWord }: { size: PatternSize | null; rows: LegRow[]; turns: TurnNumbers[]; turnWord: string }) {
  const map = patternDrawing(size, turns);
  if (!map) return null;
  const legs = rows.length === map.legs.length ? rows : [];
  const compared = legs.some((r) => r.lostMs !== null);
  const pockets = map.turns.some((t) => t.pocketR !== null);
  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${map.width} ${map.height}`} className="w-full max-w-[360px] rounded-[14px] border border-line bg-side" role="img" aria-label={`Drawing of the pattern with ${map.turns.length} turns and the timer line at the bottom`}>
        <line x1={map.line.x1} y1={map.line.y} x2={map.line.x2} y2={map.line.y} className="stroke-ink" strokeWidth={4} />
        {map.legs.map((l, i) => {
          const tone = legTone(legs[i]?.lostMs ?? null);
          return <line key={i} x1={l.from.x} y1={l.from.y} x2={l.to.x} y2={l.to.y} className={STROKE[tone]} strokeWidth={4} strokeDasharray={tone === "lost" ? "9 6" : undefined} />;
        })}
        {map.turns.map((t) => (
          <g key={t.n}>
            {t.pocketR !== null && <circle cx={t.x} cy={t.y} r={t.pocketR} fill="none" className="stroke-ink" strokeWidth={1.5} strokeDasharray="3 3" />}
            <circle cx={t.x} cy={t.y} r={t.r} className="fill-gold stroke-ink" strokeWidth={1.5} />
            <text x={t.x} y={t.y - t.r - LABEL_ABOVE} textAnchor="middle" fontSize={13} strokeWidth={4} paintOrder="stroke" className="fill-ink stroke-side">{turnWord} {t.n}</text>
          </g>
        ))}
        <text x={map.width / 2} y={map.line.y + LABEL_BELOW} textAnchor="middle" fontSize={13} className="fill-muted">Timer line</text>
      </svg>
      <figcaption className="grid gap-1 text-[14px] text-muted">
        {compared && <ul>{legs.map((r) => <li key={r.name}>{r.name}: {againstBest(r.lostMs)}</li>)}</ul>}
        {compared && <p>Dashed red legs were slower than the best run. Green legs were faster.</p>}
        {pockets && <p>A small dashed circle is the estimated pocket around that turn.</p>}
        <p>The legs are drawn straight. The horse’s real path is longer.</p>
      </figcaption>
    </figure>
  );
}
