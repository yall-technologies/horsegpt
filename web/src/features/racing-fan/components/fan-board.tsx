import { LoadFailed } from "@/components/social/states";
import { ordinal } from "@/lib/social-core";
import { EmptyState, cx } from "@core/ui";
import { leaderboard, type FanEvent } from "../data/fan";

export async function FanBoard({ ev }: { ev: FanEvent }) {
  const b = await leaderboard(ev.id);
  if (b.state === "error") return <LoadFailed what="the leaderboard" href={`/fan?event=${ev.id}&tab=board`} />;
  if (b.rows.length === 0) return <EmptyState icon="ribbon" title="No players yet" body="Be the first: pick your stable." action={{ label: "Pick my stable", href: `/fan?event=${ev.id}` }} />;
  return (
    <div className="grid grid-cols-1 gap-2">
      {ev.results_in === 0 && <p className="notice">No official results yet. Points start when the show office posts them.</p>}
      <ol className="grid grid-cols-1 gap-2" aria-label="Leaderboard">
        {b.rows.map((r, i) => (
          <li key={i} className={cx("flex items-center gap-3 rounded-[12px] border bg-card p-3", r.is_me ? "border-teal bg-teal-soft" : "border-line")}>
            <span className="w-12 shrink-0 text-center text-[17px] font-bold">{ordinal(r.place)}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{r.display_name}{r.is_me && <span className="font-normal text-muted"> (you)</span>}</span>
            <span className="shrink-0 font-semibold">{r.points} pts</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
