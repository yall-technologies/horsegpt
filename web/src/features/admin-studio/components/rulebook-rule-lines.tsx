import type { RulebookRuleRow } from "../domain/rulebook-rows";
import { setRulebookRuleAction } from "../services/set-rulebook-rule-action";
import { StudioReasonForm } from "./studio-reason-form";

/** Each rule line with what the rulebook says and where, and a form that saves a change as the next version. */
export function RulebookRuleLines({ rules }: { rules: RulebookRuleRow[] }) {
  return (
    <ul className="mt-3 grid gap-2" data-testid="rulebook-rules">
      {rules.map((r) => (
        <li key={r.id} className="rounded-[12px] border border-line p-3">
          <p className="font-semibold">{r.title}</p>
          <p className="text-[14px] text-muted">{r.rule_kind.replaceAll("_", " ")} · {r.season_label ?? "no season"} · v{r.version}{r.amount_text ? ` · ${r.amount_text}` : ""}</p>
          {r.detail ? <p className="mt-1 text-[15px]">{r.detail}</p> : null}
          {r.source_url
            ? <a className="inline-flex min-h-12 items-center text-[14px] font-semibold" href={r.source_url} target="_blank" rel="noopener noreferrer">Read the source<span className="sr-only"> for {r.title} (opens a new tab)</span></a>
            : <p className="mt-1 text-[14px] text-muted">No source yet.</p>}
          <details className="mt-1">
            <summary className="flex min-h-12 cursor-pointer items-center text-[14px] font-semibold">Change this rule</summary>
            <StudioReasonForm action={setRulebookRuleAction} hidden={{ id: r.id }} submit="Save rule">
              <div className="field">
                <label htmlFor={`amount-${r.id}`}>In short</label>
                <input id={`amount-${r.id}`} name="amount" className="input" defaultValue={r.amount_text ?? ""} maxLength={200} />
              </div>
              <div className="field">
                <label htmlFor={`detail-${r.id}`}>What the rule says</label>
                <textarea id={`detail-${r.id}`} name="detail" className="input" rows={3} defaultValue={r.detail ?? ""} required maxLength={1000} />
              </div>
              <div className="field">
                <label htmlFor={`source-${r.id}`}>Source link</label>
                <input id={`source-${r.id}`} name="source" type="url" className="input" defaultValue={r.source_url ?? ""} required maxLength={500} />
              </div>
            </StudioReasonForm>
          </details>
        </li>
      ))}
    </ul>
  );
}
