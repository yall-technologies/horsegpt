import { levelOf, readLevels } from "../domain/game";

/** The level my points reach, and how far the next one is. */
export function MyLevel({ rules, points }: { rules: string; points: number }) {
  const levels = readLevels(rules);
  const { level, next } = levelOf(levels, points);
  const left = next ? next.from - points : 0;
  return (
    <section aria-labelledby="level-h" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 id="level-h" className="text-[18px]">My level</h2>
      {!levels.length ? <p className="text-muted">Levels didn&rsquo;t load. Try again in a minute.</p> : (
        <>
          <p className="text-[20px] font-bold long-text">{level?.name ?? "No level yet"}</p>
          {next ? (
            <>
              <label htmlFor="level-bar" className="text-[15px] text-muted long-text">{left} {left === 1 ? "point" : "points"} to {next.name}</label>
              <progress id="level-bar" className="h-3 w-full appearance-none overflow-hidden rounded-full border border-line bg-side [&::-moz-progress-bar]:bg-teal [&::-webkit-progress-bar]:bg-side [&::-webkit-progress-value]:bg-teal" max={next.from - (level?.from ?? 0)} value={points - (level?.from ?? 0)} />
            </>
          ) : <p className="text-muted">That&rsquo;s the top level.</p>}
        </>
      )}
    </section>
  );
}
