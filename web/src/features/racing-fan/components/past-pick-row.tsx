import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import type { PastPick } from "../data/past-picks";
import type { ScoreRow } from "../domain/game";
import { hitsOf } from "../domain/hits";
import { raceName, type Race } from "../domain/race";

/** One finished race: what I picked, what came in, and the points. With `hidden`, only that results are in. */
export function PastPickRow({ race, pick, score, names, hidden }: { race: Race; pick: PastPick | undefined; score: ScoreRow; names: Map<string, string>; hidden: boolean }) {
  const hit = pick?.finish && !hidden ? hitsOf({ win: pick.win_entry, place: pick.place_entry, show: pick.show_entry, exactaFirst: pick.exacta_first, exactaSecond: pick.exacta_second }, pick.finish) : null;
  const name = (id: string | null | undefined) => (id ? names.get(id) ?? "A horse no longer listed" : null);
  const order = [name(pick?.exacta_first), name(pick?.exacta_second)];
  const lines = [
    { label: "Winner", text: name(pick?.win_entry), ok: hit?.win },
    { label: "First or second", text: name(pick?.place_entry), ok: hit?.place },
    { label: "Top three", text: name(pick?.show_entry), ok: hit?.show },
    { label: "In order", text: order[0] && order[1] ? `${order[0]}, then ${order[1]}` : null, ok: hit?.exacta },
  ].filter((x) => x.text);
  return (
    <li className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
      <Link href={`/race-picks/${race.id}`} className="inline-flex min-h-12 items-center font-semibold underline long-text">{raceName(race)}</Link>
      <span className="text-[15px] text-muted">{longDate(race.race_date)}</span>
      <ul className="grid gap-1">
        {lines.map((x) => (
          <li key={x.label} className="flex flex-wrap items-center gap-x-2 text-[15px]">
            <span className="text-muted">{x.label}:</span><span className="long-text">{x.text}</span>
            {x.ok && <span className="inline-flex items-center gap-1 font-semibold text-ok"><Icon name="check" size={16} />Came in</span>}
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-center gap-2 font-bold num">
        {hidden ? <Badge tone="ok">Results in</Badge> : `${score.points} ${score.points === 1 ? "point" : "points"}`}
        {!hidden && score.held && <span className="text-[14px] font-normal text-muted">Waiting for another member to confirm</span>}
      </p>
    </li>
  );
}
