import { ErrorState } from "@core/ui/error-state";
import { Card } from "@core/ui/card";
import { ActionForm } from "@/components/community/action-form";
import { takeBackPick } from "../actions/take-back-pick";
import { PickForm } from "./pick-form";
import { PickLine } from "./pick-line";
import type { PickOption } from "./pick-select";
import type { PickRow } from "../data/races";
import type { Finish } from "../domain/hits";

type Props = {
  cardId: string; open: boolean; loaded: boolean; horsesLoaded: boolean; options: PickOption[]; mine: PickRow | null; best: boolean | null; times: number | null;
  names: Map<string, string>; finish: Finish | null; points: number | null;
};

/** My pick: the form while picks are open, what I picked once they close. When my pick didn't load it says so: an empty form would save over it. */
export function PickSection({ cardId, open, loaded, horsesLoaded, options, mine, best, times, names, finish, points }: Props) {
  const line = mine && <PickLine pick={mine} names={names} finish={finish} points={points} />;
  const takeBack = mine && <ActionForm action={takeBackPick} submit="Take back my pick" variant="ghost" hidden={{ card: cardId }} />;
  return (
    <section aria-labelledby="pick-h" className="grid gap-3">
      <h2 id="pick-h" className="text-[19px]">Your pick</h2>
      {!loaded || !horsesLoaded ? <ErrorState title={loaded ? "The horses didn't load." : "Your pick didn't load."} body="Nothing was changed. Reload the page to try again." />
        : !open ? (line ?? <p className="text-muted">Picks are closed for this race.</p>)
        : options.length < 2 ? <>{line}{takeBack}<p className="text-muted">Picks open once the race has at least two horses.</p></> : (
          <Card className="grid gap-3">
            <PickForm cardId={cardId} options={options} mine={mine} best={best} times={times} />
            {takeBack}
          </Card>
        )}
    </section>
  );
}
