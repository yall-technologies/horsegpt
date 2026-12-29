import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { cx } from "@core/ui/cx";
import type { BoardRow } from "../data/boards";
import { PERCENT } from "../config/limits";

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const moved = (r: BoardRow) => (r.was_place === null || r.was_place === r.place ? null : r.was_place > r.place ? `Up ${r.was_place - r.place}` : `Down ${r.place - r.was_place}`);
export const winShare = (r: Pick<BoardRow, "winners" | "win_picks">) => (r.win_picks ? Math.round((r.winners / r.win_picks) * PERCENT) : 0);

/** A leaderboard. `show` picks the big number: points, winners, or the share of winner picks that won. */
export function BoardList({ rows, label, show = "points" }: { rows: BoardRow[]; label: string; show?: "points" | "winners" | "share" }) {
  return (
    <ol className="grid gap-2" aria-label={label} data-testid="race-board">
      {rows.map((r) => (
        <li key={r.user_id} className={cx("flex items-center gap-3 rounded-[14px] border px-4 py-3", r.is_me ? "border-teal bg-teal-soft" : "border-line bg-card")}>
          <span className="w-8 shrink-0 text-center text-lg font-bold num" aria-label={`Place ${r.place}`}>{r.place}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              {r.handle && !r.is_me ? <Link href={`/members/${r.handle}`} className="inline-flex min-h-12 items-center font-semibold underline long-text">{r.name}</Link> : <span className="font-semibold long-text">{r.name}</span>}
              {r.is_me && <Badge tone="teal">You</Badge>}
              {moved(r) && <span className="text-[14px] text-muted">{moved(r)}</span>}
            </span>
            <span className="block text-[14px] text-muted">{many(r.races, "race")} · {many(r.winners, "winner")}{r.exactas > 0 && ` · ${many(r.exactas, "time")} first and second in order`}</span>
          </span>
          <span className="shrink-0 text-right text-lg font-bold num">{show === "share" ? `${winShare(r)}%` : show === "winners" ? many(r.winners, "winner") : many(r.points, "point")}</span>
        </li>
      ))}
    </ol>
  );
}
