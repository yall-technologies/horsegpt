import Link from "next/link";
import { Card, EmptyState, ErrorState } from "@core/ui";
import { watchAmount, watchWords } from "../domain/evening-report";
import { ruleHref } from "../domain/rule-desk";
import type { Loaded } from "@core/data/safe";
import type { WatchRow } from "../server/watch";
import { NotOnYet } from "./bits";

const LINK = "inline-flex min-h-11 items-center text-[15px] font-semibold";

export function AlertNow({ res }: { res: Loaded<WatchRow> }) {
  if (res.state === "error") return <ErrorState title="The counts didn't load" body="Reload the page to try again." />;
  if (res.state === "missing") return <NotOnYet what="The watch" />;
  if (!res.rows.length) return <EmptyState icon="clock" title="Nothing is being watched" body="Alert limits show here once they are set up." />;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {res.rows.map((w) => {
        const label = watchWords(w.rule_key, w.label);
        return (
          <li key={w.rule_key}>
            <Card>
              <p className="text-[14px] font-semibold text-muted">{label}</p>
              <p className="text-[28px] font-bold leading-tight tabular-nums">{watchAmount(w.rule_key, w.amount)}</p>
              <p className="text-[14px] text-muted">
                {!w.enabled ? "Alert is off." : w.amount >= w.threshold ? `At the alert limit of ${w.threshold}.` : `Alerts when it reaches ${w.threshold}.`}
              </p>
              <div className="flex flex-wrap gap-x-4">
                <Link href={w.href} className={LINK} aria-label={`Go fix it: ${label}`}>Go fix it</Link>
                <Link href={ruleHref({ source: "health", rule_key: `${w.rule_key}.limit` })} className={LINK} aria-label={`Change the limit: ${label}`}>Change the limit</Link>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
