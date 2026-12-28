import { EmptyState, ErrorState } from "@core/ui";
import type { Loaded } from "@core/data/safe";
import { isMoneyStop, ruleId, ruleValueWords, type DeskRule } from "../domain/rule-desk";
import type { RuleChange } from "../server/rules";
import { rulePutBackAction } from "../services/rule-put-back-action";
import { when } from "./bits";
import { ReasonForm } from "./reason-form";

/** Every change to one rule, newest first, each with a way to put the older value back. */
export function RuleHistory({ rule, list }: { rule: DeskRule; list: Loaded<RuleChange> }) {
  if (list.state !== "ok") return <ErrorState title="The older values didn't load" body="Reload the page to try again." />;
  if (list.rows.length === 0) return <EmptyState icon="clock" title="Never changed" body="The first change shows here with who made it and why." />;
  return (
    <ul className="grid gap-3">
      {list.rows.map((c) => (
        <li key={c.id} className="grid gap-1 rounded-[12px] border border-line bg-card p-4">
          <p className="text-[14px] text-muted">{when(c.at)}, {c.by_name}</p>
          <p className="long-text"><span className="font-semibold">{ruleValueWords(c.was, rule.unit)}</span> to <span className="font-semibold">{ruleValueWords(c.became, rule.unit)}</span></p>
          {c.reason && <p className="text-[15px] long-text">{c.reason}</p>}
          {c.was !== null && !(isMoneyStop(rule) && c.was === false) && (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Put this older value back</summary>
              <ReasonForm action={rulePutBackAction} hidden={{ rule: ruleId(rule), change: String(c.id) }} idPrefix={`back-${c.id}`} rows={1}
                buttons={[{ value: "back", label: "Put it back", variant: "primary" }]} />
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
