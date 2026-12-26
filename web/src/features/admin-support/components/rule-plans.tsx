import Link from "next/link";
import { Badge } from "@core/ui";
import { ruleHref, ruleName, ruleValueWords } from "../domain/rule-desk";
import type { RulePlan } from "../server/rules";
import { ruleDecideAction } from "../services/rule-decide-action";
import { Section, when } from "./bits";
import { ReasonForm } from "./reason-form";

/** Changes that wait for the Owner's yes or for their time. Shows nothing when none wait. */
export function RulePlans({ rows, isOwner }: { rows: RulePlan[]; isOwner: boolean }) {
  if (rows.length === 0) return null;
  return (
    <Section id="plans" title="Changes that are waiting">
      <ul className="grid gap-3">{rows.map((p) => <li key={p.id}><Plan p={p} isOwner={isOwner} /></li>)}</ul>
    </Section>
  );
}

function Plan({ p, isOwner }: { p: RulePlan; isOwner: boolean }) {
  const waits = p.status === "waiting";
  const buttons = [
    ...(waits && isOwner ? [{ value: "yes", label: "Say yes", variant: "primary" as const }, { value: "no", label: "Say no" }] : []),
    ...(p.asked_by_me || (isOwner && !waits) ? [{ value: "cancel", label: "Call it off", confirm: "Tap again to call it off" }] : []),
  ];
  return (
    <div className="grid gap-2 rounded-[12px] border border-line bg-card p-4">
      <p className="flex flex-wrap items-center gap-2">
        <Link href={ruleHref(p)} className="font-semibold">{ruleName(p)}</Link>
        <Badge tone={waits ? "warn" : "teal"}>{waits ? "Waits for the Owner" : "Planned"}</Badge>
      </p>
      <p className="long-text">{ruleValueWords(p.was)} to <span className="font-semibold">{ruleValueWords(p.value)}</span>{p.run_at ? `, ${when(p.run_at)}` : ", right away"}</p>
      <p className="text-[15px] text-muted long-text">{p.asked_by_name ?? "Somebody"} on {when(p.asked_at)}: {p.reason}</p>
      {buttons.length > 0 && <ReasonForm action={ruleDecideAction} hidden={{ plan: p.id }} idPrefix={`plan-${p.id}`} rows={1} buttons={buttons} />}
    </div>
  );
}
