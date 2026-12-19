import { buttonClass } from "@core/ui";
import { pagePlusAction } from "../actions/page-plus-action";
import type { PageQuestion } from "../services/page-plus-reads";

// A question under a page update: choices with live counts (tap to answer or change), or an open answer box. The team
// reads open answers' words and can close the question; followers see how many answered.
export function QuestionCard({ page, q }: { page: string; q: PageQuestion }) {
  const hid = (tool: string) => <><input type="hidden" name="page" value={page} /><input type="hidden" name="id" value={q.id} /><input type="hidden" name="tool" value={tool} /></>;
  return (
    <div className="grid gap-2 border-t border-line pt-2" role="group" aria-label="Question">
      {q.choices ? (
        <ul className="grid gap-1">{q.choices.map((c, i) => (
          <li key={c}>
            <form action={pagePlusAction}>{hid("answer")}<input type="hidden" name="choice" value={i} />
              <button type="submit" disabled={q.closed || q.team} aria-pressed={q.mine?.choice === i}
                className="flex min-h-11 w-full items-center justify-between rounded-[12px] border border-line bg-side px-3 text-left aria-pressed:border-teal">
                <span>{c}</span><span className="num text-muted">{q.counts?.[i] ?? 0}</span>
              </button>
            </form>
          </li>
        ))}</ul>
      ) : !q.team && !q.closed && (
        <form action={pagePlusAction} className="grid gap-2">{hid("answer")}
          <label className="grid gap-1 font-semibold">Your answer<textarea name="text" rows={2} required defaultValue={q.mine?.answer ?? ""} className="input font-normal" /></label>
          <button type="submit" className={buttonClass("secondary", "md", "min-h-11 justify-self-start")}>{q.mine ? "Change answer" : "Answer"}</button>
        </form>
      )}
      <p className="text-[13.5px] text-muted"><span className="num">{q.answered}</span> answered{q.closed && " · Closed"}</p>
      {q.answers && q.answers.length > 0 && (
        <ul className="grid gap-1 text-[15px]">{q.answers.map((a, i) => <li key={i}><span className="font-semibold">{a.name}:</span> {a.answer}</li>)}</ul>
      )}
      {q.team && !q.closed && <form action={pagePlusAction}>{hid("close")}<button type="submit" className={buttonClass("ghost", "md", "min-h-11")}>Close question</button></form>}
    </div>
  );
}
