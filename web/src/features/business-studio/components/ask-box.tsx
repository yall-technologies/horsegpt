import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { LongField } from "@core/desk/fields";
import { askPage } from "../actions/ask-page";
import { pageAnswers } from "../data/questions";
import { studioSwitches } from "../data/switches";

const QUESTION_MAX = 1000;

/** Answers a page chose to show, my own questions to it, and a box to ask a new one. */
export async function AskBox({ page, name, mine }: { page: string; name: string; mine: boolean }) {
  if (!(await studioSwitches()).questions) return null;
  const { rows } = await pageAnswers(page);
  if (mine && rows.length === 0) return null;
  return (
    <section id="ask" aria-labelledby="ask-h" className="grid scroll-mt-20 gap-3">
      <h2 id="ask-h">Questions and answers</h2>
      {rows.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {rows.map((a) => <li key={a.id} className="grid gap-1 p-4"><p className="font-semibold long-text">{a.question}</p><p className="whitespace-pre-wrap long-text">{a.answer ?? <span className="text-muted">{a.status === "closed" ? "They closed this one without an answer." : "Waiting for their answer."}</span>}</p>{a.mine && <p className="text-[14.5px] text-muted">You asked this.</p>}</li>)}
        </ul>
      )}
      {!mine && <Fold title={`Ask ${name} a question`}><DeskForm action={askPage} submit="Send question" hidden={{ page }}><LongField name="question" label="Your question" hint="The people who run this page see your name. If they show the answer to everybody, your name stays off it." max={QUESTION_MAX} required /></DeskForm></Fold>}
    </section>
  );
}
