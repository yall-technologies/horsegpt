import { STORE } from "@features/catalog";
import { SUGGESTION_MAX, SUGGESTION_STATUSES, type BoardRow } from "../domain/suggestion-board";
import { suggestionAnswerAction } from "../services/suggestion-answer-action";
import { ReasonForm } from "./reason-form";

const SHORT = 70;
const APPS = Object.entries(STORE).map(([id, s]) => [id, s.storeName] as const).sort((a, b) => a[1].localeCompare(b[1]));
const short = (s: string) => (s.length > SHORT ? `${s.slice(0, SHORT)}…` : s);

// `row` goes away once a suggestion is joined to another; the form stays so its "saved" line can be read.
export function SuggestionAnswerForm({ id, row, all }: { id: string; row?: BoardRow; all: BoardRow[] }) {
  return (
    <ReasonForm action={suggestionAnswerAction} hidden={{ id }} buttons={[{ value: "save", label: "Save answer", variant: "primary" }]}>
      {row && <p className="long-text font-semibold">{row.body}</p>}
      <div className="field">
        <label htmlFor="ans-status">Status</label>
        <select id="ans-status" name="status" className="input" defaultValue={row?.status ?? "heard"}>
          {SUGGESTION_STATUSES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ans-answer">Answer the member sees (needed for Not now)</label>
        <textarea id="ans-answer" name="answer" className="input" rows={3} maxLength={SUGGESTION_MAX} defaultValue={row?.answer ?? ""} />
      </div>
      <div className="field">
        <label htmlFor="ans-app">Which app (optional)</label>
        <select id="ans-app" name="app" className="input" defaultValue="" aria-describedby="ans-app-hint">
          <option value="">None picked</option>
          {APPS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
        <span id="ans-app-hint" className="hint">Pick it every time you save. An earlier pick is not filled in here.</span>
      </div>
      <div className="field">
        <label htmlFor="ans-same">Same as another suggestion (optional)</label>
        <select id="ans-same" name="sameAs" className="input" defaultValue="" aria-describedby="ans-same-hint">
          <option value="">No, it stands on its own</option>
          {all.filter((o) => o.id !== id).map((o) => <option key={o.id} value={o.id}>{short(o.body)}</option>)}
        </select>
        <span id="ans-same-hint" className="hint">Picking one takes this off the list and counts its votes there.</span>
      </div>
    </ReasonForm>
  );
}
