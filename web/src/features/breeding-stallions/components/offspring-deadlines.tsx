import { shortDate } from "@/lib/care-dates";
import { centsLabel, daysBetween } from "@/lib/incentives";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import type { Loaded } from "@core/data/safe";
import type { OffspringDeadline } from "../services/load-offspring";
import type { ParentWords } from "./offspring-words";

export function OffspringDeadlines({ deadlines, today, soonDays, words }: { deadlines: Loaded<OffspringDeadline>; today: string; soonDays: number; words: ParentWords }) {
  const names = (rows: OffspringDeadline["foals"]) => rows.map((f) => f.name).join(", ");
  return (
    <div className="grid gap-2">
      <h3 className="text-[19px]">Incentive deadlines for {words.their} offspring</h3>
      {deadlines.state === "error" ? <ErrorState title="Deadlines can't be read right now" body="Try again in a minute." />
        : !deadlines.rows.length ? <p className="text-muted">None coming up. Deadlines show for the incentive programs listed on {words.their} stallion page.</p>
        : (
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {deadlines.rows.map((d, i) => {
              const entered = d.foals.filter((f) => f.in), out = d.foals.filter((f) => !f.in);
              return (
                <li key={`${d.program_id}-${d.due_on}-${i}`} className="grid gap-0.5 px-4 py-3">
                  <p className="flex flex-wrap items-center gap-2 font-semibold num">Due {shortDate(d.due_on, today)}{daysBetween(today, d.due_on) <= soonDays && <Badge tone="warn">Soon</Badge>}</p>
                  <p className="long-text">{d.program}: {d.label}{d.fee_cents !== null ? `, fee ${centsLabel(d.fee_cents)}` : ""}</p>
                  {entered.length > 0 && <p className="text-[15px] long-text">Already in: {names(entered)}</p>}
                  {out.length > 0 && <p className="text-[15px] long-text">Not in yet: {names(out)}</p>}
                  {!d.foals.length && <p className="text-[15px] text-muted">No foals of that year shown on this page.</p>}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
