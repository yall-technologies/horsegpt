import { ErrorState } from "@core/ui/error-state";
import { PAST_READ, PAST_SHOWN } from "../config/limits";
import { myPastPicks } from "../data/me";
import { racesByIds } from "../data/races";
import { runnerNames } from "../data/runner-names";
import type { ScoreRow } from "../domain/game";
import { PastPickRow } from "./past-pick-row";

/** My picks in races with results, newest first. */
export async function PastPicks({ scores, hidden }: { scores: ScoreRow[]; hidden: boolean }) {
  const shown = scores.slice(0, PAST_READ);
  const [picks, races] = await Promise.all([myPastPicks(), racesByIds(shown.map((s) => s.card_id))]);
  const ids = new Set(shown.map((s) => s.card_id));
  const names = await runnerNames(picks.rows.filter((p) => ids.has(p.card_id)).flatMap((p) => [p.win_entry, p.place_entry, p.show_entry, p.exacta_first, p.exacta_second]));
  const rows = shown.flatMap((score) => {
    const race = races.rows.find((r) => r.id === score.card_id);
    return race ? [<PastPickRow key={score.card_id} race={race} score={score} pick={picks.rows.find((p) => p.card_id === score.card_id)} names={names} hidden={hidden} />] : [];
  });
  return (
    <section aria-labelledby="past-h" className="grid gap-2">
      <h2 id="past-h" className="text-[18px]">Past picks</h2>
      {picks.state === "error" || races.state === "error" ? <ErrorState title="Your past picks didn't load" body="Try again in a minute." /> : (
        <>
          <ul className="grid gap-2">{rows.slice(0, PAST_SHOWN)}</ul>
          {rows.length > PAST_SHOWN && (
            <details className="grid gap-2">
              <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Show {rows.length - PAST_SHOWN} older</summary>
              <ul className="grid gap-2">{rows.slice(PAST_SHOWN)}</ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
