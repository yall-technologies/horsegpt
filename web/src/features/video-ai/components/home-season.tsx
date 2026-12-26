import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";
import { formatMs } from "@/lib/tools/runs";
import { listPatterns, recap } from "../data/runs";

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** The member's filmed runs this season, one row for each horse and pattern. */
export async function HomeSeason({ from, to, reels }: { from: string; to: string; reels: boolean }) {
  const [rows, patterns] = await Promise.all([recap(from, to), listPatterns()]);
  return (
    <section aria-labelledby="season" className="mb-8">
      <h2 id="season" className="mb-3 text-[19px]">This season</h2>
      {rows.failed ? <ErrorState title="Your season didn't load" body="Reload the page to try again." /> : (
        <div className="rounded-[16px] border border-line bg-card">
          {rows.rows.length === 0 ? (
            <p className="px-4 py-3">No filmed runs this season yet. <Link href="/video/run-clock" className="underline">Time a run from video</Link>.</p>
          ) : (
            <ul className="divide-y divide-line">
              {rows.rows.map((r) => (
                <li key={`${r.animal_id} ${r.pattern}`} className="grid gap-0.5 px-4 py-3">
                  <span className="font-semibold long-text">{r.horse_name ?? "No horse picked"} · {patterns.find((p) => p.key === r.pattern)?.name ?? "Other"}</span>
                  <span className="num text-[15px]">
                    {count(r.runs, "run")} · {count(r.arenas, "arena")}
                    {r.first_ms !== null && r.last_ms !== null && ` · first ${formatMs(r.first_ms)}, latest ${formatMs(r.last_ms)}`}
                  </span>
                  {r.best_ms !== null && r.best_log && <Link href={`/video/${r.best_log}`} className="inline-flex min-h-11 items-center justify-self-start underline">Best {formatMs(r.best_ms)}</Link>}
                </li>
              ))}
            </ul>
          )}
          {reels && <p className="border-t border-line px-4 py-2"><Link href="/video/reels" className="inline-flex min-h-11 items-center underline">Make a reel of your runs</Link></p>}
        </div>
      )}
    </section>
  );
}
