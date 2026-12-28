import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import { formatMs, splitLabel, type Run, type RunStats } from "../domain/runs";

/** The little bar chart's drawing box. */
const CHART = { width: 300, height: 80, gap: 4, shortest: 16, headroom: 20, corner: 3 };

function Trend({ runs }: { runs: Run[] }) {
  if (runs.length < 2) return null;
  const max = Math.max(...runs.map((r) => r.ms));
  const min = Math.min(...runs.map((r) => r.ms));
  const span = Math.max(1, max - min);
  const bw = (CHART.width - CHART.gap * (runs.length - 1)) / runs.length;
  return (
    <figure className="grid gap-1">
      <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} className="h-20 w-full max-w-[420px]" role="img"
        aria-label={`Last ${runs.length} runs, oldest first: ${runs.map((r) => formatMs(r.ms, 2)).join(", ")} seconds. Shorter bars are faster.`}>
        {runs.map((r, i) => {
          const bh = CHART.shortest + ((r.ms - min) / span) * (CHART.height - CHART.headroom);
          return <rect key={r.id} x={i * (bw + CHART.gap)} y={CHART.height - bh} width={bw} height={bh} rx={CHART.corner} fill={r.ms === min ? "#095751" : "#C9BFA8"} />;
        })}
      </svg>
      <figcaption className="text-[14px] text-muted">Oldest run on the left. Shorter is faster, and the fastest is teal.</figcaption>
    </figure>
  );
}

const STAT = "rounded-[12px] bg-side p-2";

/** Personal best, average, trend and splits for one horse and pattern. */
export function RunGroup({ title, pattern, stats }: { title: string; pattern: string | undefined; stats: RunStats }) {
  const slow = stats.slowestSplit;
  return (
    <Card className="grid h-full content-start gap-3" data-testid="run-group">
      <h3 className="text-[18px]">{title}</h3>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className={STAT}><dt className="text-[13px] text-muted">Personal best</dt><dd className="num text-[20px] font-bold">{formatMs(stats.best.ms, 2)}</dd></div>
        <div className={STAT}><dt className="text-[13px] text-muted">Average</dt><dd className="num text-[20px] font-bold">{formatMs(stats.average, 2)}</dd></div>
        <div className={STAT}><dt className="text-[13px] text-muted">Runs</dt><dd className="num text-[20px] font-bold">{stats.count}</dd></div>
      </dl>
      <p>{stats.trendWords}</p>
      <p><span>Best run:</span> {longDate(stats.best.date)}</p>
      <Trend runs={stats.last10} />
      {stats.bestSplits && (
        <div>
          <h4 className="mb-1 font-semibold">Best splits</h4>
          <p className="mb-1"><span>Your perfect run:</span> <span className="num">{formatMs(stats.bestSplits.reduce((a, b) => a + b, 0), 2)} s</span></p>
          <ul className="grid gap-0.5 text-[15px]">
            {stats.bestSplits.map((b, i) => (
              <li key={i} className="num flex justify-between gap-2"><span>{splitLabel(pattern, i)}</span><span>{formatMs(b, 2)} s</span></li>
            ))}
          </ul>
          {slow && slow.avgLossMs > 0 && (
            <div className="mt-2 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">
              <p><span className="font-semibold">Most time lost:</span> <span className="font-semibold">{splitLabel(pattern, slow.index)}</span></p>
              <p><span>Average time lost there against your best:</span> <span className="num">{formatMs(slow.avgLossMs, 2)} s</span></p>
              <p>That&rsquo;s the part to practice.</p>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
