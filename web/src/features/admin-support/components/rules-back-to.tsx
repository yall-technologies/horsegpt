import { Button, ErrorState } from "@core/ui";
import { zonedToIso } from "@/lib/sales/auction";
import { ruleName, ruleValueWords, type DeskRule } from "../domain/rule-desk";
import { STAFF_ZONE } from "../domain/staff-zone";
import { rulesSince } from "../server/rules";
import { rulesBackToAction } from "../services/rules-back-to-action";
import { Section } from "./bits";
import { ReasonForm } from "./reason-form";

/** See what every rule was at one time, and (Owner) put them all back. */
export async function RulesBackTo({ at, rules, isOwner }: { at: string; rules: readonly DeskRule[]; isOwner: boolean }) {
  const iso = zonedToIso(at, STAFF_ZONE);
  const then = iso ? await rulesSince(iso) : null;
  const names = new Map(rules.map((r) => [`${r.source}:${r.rule_key}`, r]));
  return (
    <Section id="back" title="How it was before" sub="Pick a day and time to see which rules are different now.">
      <form action="/admin/settings" className="flex flex-wrap items-end gap-2">
        <div className="field">
          <label htmlFor="rules-at">Day and time (Central)</label>
          <input id="rules-at" name="at" type="datetime-local" className="input" defaultValue={at} required />
        </div>
        <Button type="submit">Show</Button>
      </form>
      {then && then.state !== "ok" && <ErrorState title="That didn't load" body="Reload the page to try again." />}
      {then?.state === "ok" && then.rows.length === 0 && <p role="status">Nothing is different from that time.</p>}
      {then?.state === "ok" && then.rows.length > 0 && (
        <>
          <ul className="grid gap-2">
            {then.rows.map((t) => {
              const rule = names.get(`${t.source}:${t.rule_key}`);
              return (
                <li key={`${t.source}:${t.rule_key}`} className="rounded-[12px] border border-line bg-card p-3 long-text">
                  <span className="font-semibold">{rule ? ruleName(rule) : t.rule_key}</span>: {ruleValueWords(t.then_value, rule?.unit)} then, {ruleValueWords(t.now_value, rule?.unit)} now
                </li>
              );
            })}
          </ul>
          {isOwner && (
            <ReasonForm action={rulesBackToAction} hidden={{ at }} idPrefix="back-to" rows={1}
              reasonHint="A switch that lets money move is never turned on this way. Turn it on by itself."
              buttons={[{ value: "back", label: "Put them all back", variant: "danger", confirm: "Tap again to put them all back" }]} />
          )}
        </>
      )}
    </Section>
  );
}
