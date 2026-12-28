import { ErrorState } from "@core/ui/error-state";
import type { Loaded } from "@core/data/safe";
import { PICKS_SHOWN } from "../config/limits";
import type { BoardRow } from "../data/boards";
import type { PickRow } from "../data/races";
import type { Finish } from "../domain/hits";
import { PickLine } from "./pick-line";

type Props = { picks: Loaded<PickRow>; open: boolean; total: number; board: BoardRow[]; names: Map<string, string>; finish: Finish | null; myPoints: number | null };

/** What everybody picked. Others' picks stay hidden until the race closes. */
export function MemberPicks({ picks, open, total, board, names, finish, myPoints }: Props) {
  const rows = picks.rows;
  const byUser = new Map(board.map((r) => [r.user_id, r]));
  const item = (p: PickRow) => {
    const row = byUser.get(p.user_id);
    return <li key={p.id}><PickLine pick={p} names={names} finish={finish} name={row?.name} handle={row?.handle}
      points={finish ? (p.is_me ? myPoints : row?.points) : null} /></li>;
  };
  return (
    <section aria-labelledby="picks-h" className="grid gap-3">
      <h2 id="picks-h" className="text-[19px]">Members&rsquo; picks ({open ? Math.max(total, rows.length) : rows.length})</h2>
      {picks.state === "error" ? <ErrorState title="The picks didn't load." body="It may be a weak signal. Reload the page to try again." /> : (
        <>
          {open && rows.every((p) => p.is_me) && <p className="text-muted">Other members&rsquo; picks show once this race closes.</p>}
          {!open && rows.length === 0 && <p className="text-muted">No picks to show for this race.</p>}
          <ul className="grid gap-2">{rows.slice(0, PICKS_SHOWN).map(item)}</ul>
          {rows.length > PICKS_SHOWN && (
            <details>
              <summary className="min-h-12 cursor-pointer py-3 font-semibold text-teal-dark">Show all {rows.length}</summary>
              <ul className="grid gap-2">{rows.slice(PICKS_SHOWN).map(item)}</ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
