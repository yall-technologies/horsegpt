import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { filterRows, stockHref, type BoardQuery, type BoardRow } from "./board-rows";
import { StockCard } from "./stock-card";

const SHOWN = 60;
/** The cards that match, a page at a time, with the switch for sold and retired animals. */
export function BoardList({ rows, query, today }: { rows: BoardRow[]; query: BoardQuery; today: string }) {
  const { shown, gone } = filterRows(rows, query);
  const cut = SHOWN * (query.more + 1), left = shown.length - cut;
  return (
    <>
      {shown.length === 0 ? (
        <EmptyState icon="flag" title="No animal to show here" body="Try another search, or show all animals."
          action={{ label: "Show all animals", href: "/stock?show=all" }} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.slice(0, cut).map((r) => <li key={r.animal.id}><StockCard row={r} today={today} /></li>)}
        </ul>
      )}
      {left > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-3">
          <ButtonLink href={stockHref(query, { more: query.more + 1 })} scroll={false}>Show {Math.min(SHOWN, left)} more</ButtonLink>
          <span className="num text-muted">{cut} of {shown.length} shown</span>
        </p>
      )}
      {!query.status && (gone > 0 || query.all) && (
        <p className="mt-4">
          <Link href={stockHref(query, { all: !query.all, more: 0 })} className="inline-flex min-h-11 items-center underline">
            {query.all ? "Show only stock in use" : `Show sold and retired too (${gone})`}
          </Link>
        </p>
      )}
    </>
  );
}
