import { placesIn } from "../domain/check-prompt";
import { alwaysOn, isMoneyStop, ruleBoxText, ruleName, ruleRange, type DeskRule } from "../domain/rule-desk";

const PROMPT_ROWS = 14;
const JSON_ROWS = 4;

/** The box for one rule's value, by its kind, with what it does and its range under it. */
export function RuleValueField({ rule, id }: { rule: DeskRule; id: string }) {
  const places = rule.source === "prompt" ? placesIn(ruleBoxText(rule)) : [];
  const hint = [rule.about, ruleRange(rule), rule.owner_only ? "Only the Owner can change this." : null,
    isMoneyStop(rule) ? "It stops money. Any staff person can turn it on, and only the Owner can turn it off." : rule.money ? "It touches money, so only the Owner can turn it on." : null,
    places.length > 0 ? `Keep ${places.map((p) => `{{${p}}}`).join(", ")}: the app fills it in.` : null].filter(Boolean).join(" ");
  const about = { "aria-describedby": `${id}-about` };
  const text = ruleBoxText(rule);
  const number = rule.kind === "integer" || rule.kind === "number";
  return (
    <div className="field">
      <label htmlFor={`${id}-value`}>{ruleName(rule)}</label>
      {rule.kind === "boolean" ? (
        <select id={`${id}-value`} name="value" className="input" defaultValue={text} {...about}>
          <option value="true">On</option>
          {!alwaysOn(rule) && <option value="false">Off</option>}
        </select>
      ) : rule.choices.length > 0 ? (
        <select id={`${id}-value`} name="value" className="input" defaultValue={text} {...about}>
          {rule.choices.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
        </select>
      ) : rule.kind === "longtext" || rule.kind === "json" ? (
        <textarea id={`${id}-value`} name="value" className="input" rows={rule.kind === "json" ? JSON_ROWS : PROMPT_ROWS} defaultValue={text}
          maxLength={rule.max_length ?? undefined} {...about} />
      ) : (
        <input id={`${id}-value`} name="value" className="input" defaultValue={text} type={number ? "number" : "text"}
          inputMode={rule.kind === "integer" ? "numeric" : rule.kind === "number" ? "decimal" : "text"} step={rule.kind === "number" ? "any" : undefined}
          min={rule.min_value ?? undefined} max={rule.max_value ?? undefined} maxLength={rule.max_length ?? undefined} {...about} />
      )}
      <span id={`${id}-about`} className="hint">{hint}</span>
    </div>
  );
}
