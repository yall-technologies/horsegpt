import { Badge } from "@core/ui";
import { whenText } from "@/lib/booking-core";
import { PULL_WORDS, inPullOrder, pullSummary, type PullRow, type PullState } from "../domain/pull-words";

const TONE: Record<PullState, "ok" | "warn" | "danger" | "neutral"> = { fine: "ok", late: "warn", alert: "danger", never: "neutral", off: "neutral" };

export function PullList({ rows, now, tz }: { rows: PullRow[] | null; now: number; tz: string }) {
  if (!rows) return <p role="alert" className="error-box">The results database didn&rsquo;t answer, so its loads aren&rsquo;t known.</p>;
  const s = pullSummary(rows, now);
  return (
    <>
      <p className="text-[15px] text-muted">{s.loaded} of {s.total} sources have loaded.{s.newest ? ` The newest load finished ${whenText(s.newest, tz)}.` : ""}</p>
      {s.overdue > 0 ? <p className="text-[15px] text-muted">Overdue: {s.overdue}. The app doesn&rsquo;t start loads on its own yet.</p> : null}
      <ul className="grid gap-2">
        {inPullOrder(rows, now).map(({ row, state }) => (
          <li key={row.slug} className="rounded-[12px] border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{row.name}</p>
              <Badge tone={TONE[state]}>{PULL_WORDS[state]}</Badge>
            </div>
            {row.last_finished_at ? <p className="mt-1 text-[14px] text-muted">Last load: {whenText(row.last_finished_at, tz)}</p> : null}
            {!row.has_loader ? <p className="mt-1 text-[14px] text-muted">No loader is built for it.</p> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
