import { longDate } from "@/lib/care-dates";
import { matches, weekDates, weekOf, type Player } from "../domain/league";

/** This week's head to head matches, or the first week's before the league starts. */
export function MatchList({ players, starts, ends, today }: { players: Player[]; starts: string; ends: string; today: string }) {
  if (today > ends) return null;
  const week = today < starts ? 0 : weekOf(starts, today);
  const { from, to } = weekDates(starts, ends, week);
  const list = matches(players, starts, ends, week);
  return (
    <section aria-labelledby="matches-h" className="grid gap-2">
      <h2 id="matches-h" className="text-[18px]">{today < starts ? "First week's matches" : "This week's matches"}</h2>
      <p className="text-[15px] text-muted">{longDate(from)} to {longDate(to)}</p>
      {!list.length ? <p className="text-muted">Matches start when a second member joins.</p> : (
        <ul className="grid gap-2">
          {list.map((m) => (
            <li key={m.a.id} className="rounded-[14px] border border-line bg-card px-4 py-3 long-text">
              {m.b ? <><strong>{m.a.name}</strong> <span className="num">{m.aPoints}</span> against <strong>{m.b.name}</strong> <span className="num">{m.bPoints}</span></>
                : <><strong>{m.a.name}</strong> rests this week</>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
