import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";
import { seasonOf } from "../domain/rules-text";
import type { RunCard, VideoRules, VideoSwitches } from "../domain/run-types";
import { runPictures } from "../data/run-pictures";
import { listRuns, runsFromThisDay, streakWeeks } from "../data/runs";
import { HomeSeason } from "./home-season";
import { RunCardLink } from "./run-card";
import { RunList } from "./run-list";

const NEWEST_FOLLOWED = 3;

/** The member's last and best runs, season, this day in other years and streak, then runs from those they follow. */
export async function HomeRuns({ last, switches, rules, today }: { last: RunCard | undefined; switches: VideoSwitches; rules: VideoRules; today: string }) {
  const same = last?.animal_id ? Object.fromEntries(Object.entries({ animal: last.animal_id, pattern: last.pattern, size: last.size, sort: "fast" }).filter((e): e is [string, string] => Boolean(e[1]))) : null;
  const [fastest, thisDay, weeks, followed] = await Promise.all([
    same ? listRuns("mine", same, 1) : null,
    last ? runsFromThisDay() : null,
    switches.streaks && last ? streakWeeks() : 0,
    listRuns("following", {}, NEWEST_FOLLOWED),
  ]);
  const best = fastest?.rows[0]?.best_ms != null ? fastest.rows[0] : undefined;
  const pictures = await runPictures([last, best, ...(thisDay?.rows ?? []), ...followed.rows].filter((r): r is RunCard => Boolean(r)));
  const picture = (r: RunCard) => (r.poster_path ? pictures[r.poster_path] : undefined);
  const season = seasonOf(today, rules.seasonEnds);
  return (
    <>
      {last && (
        <>
          {weeks >= rules.streakFrom && <p className="mb-3 font-semibold">{weeks} {weeks === 1 ? "week" : "weeks"} in a row with a filmed run.</p>}
          <ul className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <li className="grid min-w-0 grid-rows-[auto_1fr] gap-1">
              <h2 className="text-[19px]">{best?.run_id === last.run_id ? "Last run, and your best" : "Last run"}</h2>
              <RunCardLink run={last} picture={picture(last)} />
            </li>
            {best && best.run_id !== last.run_id && (
              <li className="grid min-w-0 grid-rows-[auto_1fr] gap-1">
                <h2 className="text-[19px]">Best run, same horse and pattern</h2>
                <RunCardLink run={best} picture={picture(best)} />
              </li>
            )}
          </ul>
          {switches.recaps && <HomeSeason from={season.from} to={season.to} reels={switches.reels} />}
          {thisDay && thisDay.rows.length > 0 && (
            <section aria-labelledby="this-day" className="mb-8">
              <h2 id="this-day" className="mb-3 text-[19px]">On this day</h2>
              <RunList runs={thisDay.rows} pictures={pictures} />
            </section>
          )}
        </>
      )}
      <section aria-labelledby="followed" className="mb-8">
        <h2 id="followed" className="mb-3 text-[19px]">From people and horses you follow</h2>
        {followed.failed ? <ErrorState title="Their runs didn't load" body="Reload the page to try again." />
          : followed.rows.length > 0 ? <RunList runs={followed.rows} pictures={pictures} />
            : (
              <p className="rounded-[16px] border border-line bg-card px-4 py-3">
                Nothing new yet. Follow a horse or a rider and their runs show here.
                {switches.everyone && <> <Link href="/video/everyone" className="underline">See everybody&apos;s runs</Link>.</>}
              </p>
            )}
      </section>
    </>
  );
}
