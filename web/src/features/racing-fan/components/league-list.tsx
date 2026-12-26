import type { Loaded } from "@core/data/safe";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import type { League } from "../data/leagues";
import { LeagueCard } from "./league-card";

/** A headed list of leagues with its own empty and didn't-load words. */
export function LeagueList({ id, title, list, today, empty }: { id: string; title: string; list: Loaded<League>; today: string; empty: { title: string; body: string } }) {
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="text-[18px]">{title}</h2>
      {list.state === "error" ? <ErrorState title="This list didn't load" body="Try again in a minute." />
        : list.state === "missing" ? <EmptyState icon="ribbon" title="Leagues aren't switched on yet" body="Nothing was lost. Try again later." />
        : !list.rows.length ? <EmptyState icon="ribbon" title={empty.title} body={empty.body} />
        : <ul className="grid gap-2 md:grid-cols-2">{list.rows.map((l) => <LeagueCard key={l.id} league={l} today={today} />)}</ul>}
    </section>
  );
}
