import { dayStreak, winnerStreak, type ScoreRow } from "../domain/game";

const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Winners in a row and days in a row. `scores` is null while results are hidden; `saver` is null when the rule can't be read. */
export function MyStreaks({ scores, days, today, saver }: { scores: ScoreRow[] | null; days: string[]; today: string; saver: { every: number; most: number } | null }) {
  const win = scores ? winnerStreak(scores) : null;
  const day = saver ? dayStreak(days, today, saver.every, saver.most) : null;
  return (
    <section aria-labelledby="streaks-h" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 id="streaks-h" className="text-[18px]">My streaks</h2>
      {win && <p><span className="font-bold num">{many(win.now, "winner")} in a row</span><span className="text-muted"> · best {win.best}</span></p>}
      {day ? (
        <p><span className="font-bold num">{many(day.now, "day")} in a row, {many(day.saved, "saved day")}</span><span className="text-muted"> · best {day.best}</span></p>
      ) : <p className="text-muted">Days in a row didn&rsquo;t load. Try again in a minute.</p>}
      {saver && saver.most > 0 && <p className="text-[15px] text-muted">Every {saver.every} days in a row earns a saved day, up to {saver.most}. A missed day uses one.</p>}
    </section>
  );
}
