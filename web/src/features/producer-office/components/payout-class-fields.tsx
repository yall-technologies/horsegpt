import { Field, Select, TextInput } from "@/components/care/fields";
import type { Klass } from "@/lib/data/producer";
import { payoutRules } from "../data/payout-reads";
import { ADDED_CHOICES, JUDGES_MAX, SCORE_CHOICES, UNFILLED_CHOICES } from "../domain/payout-class";
import { summaryClass } from "./section";

/** The payout choices on the class form. */
export async function ClassPayoutFields({ k, p }: { k?: Klass; p: string }) {
  const rules = (await payoutRules()).rows.filter((r) => r.active || r.id === k?.payout_rule_id);
  return (
    <div className="grid gap-3">
      <Field label="Payout rule" htmlFor={`${p}-rule`}>
        <Select id={`${p}-rule`} name="payout_rule" defaultValue={k?.payout_by === "rule" ? k.payout_rule_id ?? "" : ""}>
          <option value="">I&apos;ll type the split myself</option>
          {rules.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
      </Field>
      <details className="rounded-[12px] border border-line px-3 py-1">
        <summary className={summaryClass}>More payout choices</summary>
        <div className="grid gap-3 py-2 md:grid-cols-2">
          <Field label="Division gaps (seconds, optional)" htmlFor={`${p}-gaps`} hint="One number for each step, like 0.5, 0.5, 1">
            <TextInput id={`${p}-gaps`} name="gaps" inputMode="decimal" defaultValue={k?.gaps?.join(", ") ?? ""} aria-describedby={`${p}-gaps-hint`} />
          </Field>
          <Field label="Added money goes" htmlFor={`${p}-addsplit`}>
            <Select id={`${p}-addsplit`} name="added_split" defaultValue={k?.added_split ?? ""}>
              <option value="">As the payout rule says</option>
              {ADDED_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="If nobody fills a place" htmlFor={`${p}-unfilled`} hint="If you type the split yourself, money for empty places stays unpaid until you pick one here.">
            <Select id={`${p}-unfilled`} name="unfilled" defaultValue={k?.unfilled ?? ""} aria-describedby={`${p}-unfilled-hint`}>
              <option value="">As the payout rule says</option>
              {UNFILLED_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Judges (judged classes)" htmlFor={`${p}-judges`}>
            <TextInput id={`${p}-judges`} name="judges" type="number" min={1} max={JUDGES_MAX} inputMode="numeric" defaultValue={String(k?.judges ?? 1)} />
          </Field>
          <Field label="How scores add up" htmlFor={`${p}-score`}>
            <Select id={`${p}-score`} name="score_rule" defaultValue={k?.score_rule ?? "sum"}>{SCORE_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          </Field>
        </div>
      </details>
    </div>
  );
}
