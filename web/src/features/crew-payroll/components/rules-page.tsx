import type { Metadata } from "next";
import { longDate } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { FEDERAL, PAPER_WHO, STATES, WORK_KIND_SHORT, wordOf } from "../config/limits";
import { ruleWords } from "../domain/rule-words";
import { loadRules, type RuleRow } from "../services/load-rules";
import { Part, Row } from "./bits";
import { PaperKindForm, PayRuleForm } from "./rules-forms";
import { PartFailed } from "./shell";

export const rulesMetadata: Metadata = { title: "Crew pay rules" };
const place = (r: RuleRow) => (r.state === FEDERAL ? "Federal" : STATES[r.state] ?? r.state);
/** Admin: when overtime starts in each state, and the papers an employer keeps. Changing a row changes the app right away. */
export async function RulesPage() {
  const d = await loadRules(), rules = [...d.rules].sort((a, b) => Number(b.state === FEDERAL) - Number(a.state === FEDERAL) || place(a).localeCompare(place(b)));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Crew pay rules" sub="When overtime starts, by state and kind of work, and the papers to keep on each worker. A state without its own rule uses the federal one. Every change goes in the audit log." />
      {d.failed && <PartFailed />}
      <Part id="rules" title="Overtime rules">
        <ul className="grid gap-3">{rules.map((r) => (
          <Row key={r.id}>
            <div className="flex flex-wrap items-center gap-2"><h3>{facts(place(r), wordOf(WORK_KIND_SHORT, r.work_kind))}</h3>{!r.active && <Badge>Off</Badge>}{!r.checked_on && <Badge tone="warn">Not checked on the official page</Badge>}</div>
            <p>{ruleWords({ ...r, rule_state: r.state })}</p>
            {r.note && <p className="text-[15px] text-muted">{r.note}</p>}
            <p className="text-[15px] text-muted">{facts(`From ${longDate(r.starts_on)}`, r.checked_on && `checked ${longDate(r.checked_on)}`)}</p>
            <a href={r.source_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline">{r.source_name}</a>
            <MoreBox key={JSON.stringify(r)} title="Change this rule"><PayRuleForm r={r} /></MoreBox>
          </Row>))}</ul>
        <MoreBox key={rules.length} title="Add a rule"><PayRuleForm /></MoreBox>
      </Part>
      <Part id="papers" title="Papers to keep">
        <ul className="grid gap-3">{d.kinds.map((k) => (
          <Row key={k.id}>
            <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 long-text">{k.label}</h3><Badge>{wordOf(PAPER_WHO, k.who)}</Badge>{!k.active && <Badge>Off</Badge>}</div>
            {(k.help || k.keep_words) && <p className="text-[15px] text-muted">{[k.help, k.keep_words && `${k.keep_words}.`].filter(Boolean).join(" ")}</p>}
            <MoreBox key={JSON.stringify(k)} title="Change this paper"><PaperKindForm k={k} /></MoreBox>
          </Row>))}</ul>
        <MoreBox key={d.kinds.length} title="Add a paper"><PaperKindForm /></MoreBox>
      </Part>
    </div>
  );
}
