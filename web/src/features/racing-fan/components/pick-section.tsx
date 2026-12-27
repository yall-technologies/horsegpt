import { Card } from "@core/ui/card";
import { ActionForm } from "@/components/community/action-form";
import { takeBackPick } from "../actions/take-back-pick";
import { PickForm } from "./pick-form";
import { PickLine } from "./pick-line";
import type { PickOption } from "./pick-select";
import type { PickRow } from "../data/races";
import type { Finish } from "../domain/hits";

type Props = {
  cardId: string; open: boolean; options: PickOption[]; mine: PickRow | null; best: boolean; times: number | null;
  names: Map<string, string>; finish: Finish | null; points: number | null;
};

/** My pick: the form while picks are open, what I picked once they close. */
export function PickSection({ cardId, open, options, mine, best, times, names, finish, points }: Props) {
  return (
    <section aria-labelledby="pick-h" className="grid gap-3">
      <h2 id="pick-h" className="text-[19px]">Your pick</h2>
      {!open ? (mine ? <PickLine pick={mine} names={names} finish={finish} points={points} /> : <p className="text-muted">Picks are closed for this race.</p>)
        : options.length < 2 ? <p className="text-muted">Picks open once the race has at least two horses.</p> : (
          <Card className="grid gap-3">
            <PickForm cardId={cardId} options={options} mine={mine} best={best} times={times} />
            {mine && <ActionForm action={takeBackPick} submit="Take back my pick" variant="ghost" hidden={{ card: cardId }} />}
          </Card>
        )}
    </section>
  );
}
