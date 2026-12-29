import { LoadFailed } from "@/components/social/states";
import { ordinal } from "@/lib/social-core";
import { cx } from "@core/ui";
import { judgeBoard } from "../data/fan";

/** Who scored closest to the judges across the whole show. */
export async function FanJudgeBoard({ event, href }: { event: string; href: string }) {
  const b = await judgeBoard(event);
  return (
    <section aria-labelledby="closest-h" className="grid grid-cols-1 gap-2">
      <h2 id="closest-h" className="text-[18px]">Closest to the judges</h2>
      {b.state === "error" ? <LoadFailed what="this list" href={href} />
        : b.state === "missing" ? <p className="text-muted">This list isn&rsquo;t switched on yet.</p>
        : !b.rows.length ? <p className="text-muted">Nothing to compare yet. Score a run, and you show here once the judges post.</p>
        : (
          <ol className="grid grid-cols-1 gap-2" aria-label="Closest to the judges">
            {b.rows.map((r, i) => (
              <li key={i} className={cx("flex items-center gap-3 rounded-[12px] border bg-card p-3", r.is_me ? "border-teal bg-teal-soft" : "border-line")}>
                <span className="w-12 shrink-0 text-center text-[17px] font-bold">{ordinal(r.place)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}{r.is_me && <span className="font-normal text-muted"> (you)</span>}</span>
                  <span className="block text-[14px] text-muted">{r.runs} {r.runs === 1 ? "run" : "runs"} scored</span>
                </span>
                <span className="shrink-0 font-semibold">{r.points} pts</span>
              </li>
            ))}
          </ol>
        )}
    </section>
  );
}
