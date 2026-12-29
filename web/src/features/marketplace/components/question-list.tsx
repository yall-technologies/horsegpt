import "server-only";
import { Button, ConfirmButton } from "@core/ui";
import { Field, TextArea } from "@/components/care/fields";
import { sinceLabel } from "@/lib/market/core";
import { answerQuestion } from "../actions/question-answer";
import { askQuestion } from "../actions/question-ask";
import { dropQuestion } from "../actions/question-drop";
import { readRows } from "../data/call";
import { TEXT } from "../domain/form";
import { AdActForm } from "./ad-act-form";
import { Box, Section } from "./section";

type Question = { id: string; body: string; answer: string | null; asked_name: string; mine: boolean; can_answer: boolean; can_drop: boolean; created_at: string };

/** Public questions on an ad: everyone who sees the ad reads them and the answers. */
export async function QuestionList({ listingId, canAsk }: { listingId: string; canAsk: boolean }) {
  const { rows, failed } = await readRows<Question>("listing_questions_list", { p_listing: listingId });
  return (
    <Section id="questions" title="Questions" sub="Everyone who sees this ad can read these.">
      {failed && <p role="alert">The questions didn&rsquo;t load. Refresh to try again.</p>}
      {!failed && !rows.length && <p className="text-muted">No questions yet.</p>}
      {rows.length > 0 && (
        <ul className="grid gap-2" aria-label="Questions about this ad">
          {rows.map((q) => (
            <li key={q.id}>
              <Box>
                <p className="text-[14.5px] text-muted"><span data-no-translate>{q.mine ? "" : q.asked_name}</span>{q.mine && <span>You asked</span>} · <span>{sinceLabel(q.created_at)}</span></p>
                <p className="font-semibold long-text" data-no-translate>{q.body}</p>
                {q.answer && <p className="rounded-[12px] bg-side px-3 py-2 long-text"><span className="font-semibold">Seller&rsquo;s answer: </span><span data-no-translate>{q.answer}</span></p>}
                {q.can_answer && !q.answer && (
                  <AdActForm action={answerQuestion}>
                    <input type="hidden" name="question" value={q.id} />
                    <input type="hidden" name="listing" value={listingId} />
                    <Field label="Your answer" htmlFor={`a-${q.id}`}><TextArea id={`a-${q.id}`} name="answer" rows={2} maxLength={TEXT.body} required /></Field>
                    <Button type="submit" variant="secondary" className="justify-self-start">Post the answer</Button>
                  </AdActForm>
                )}
                {q.can_drop && (
                  <AdActForm action={dropQuestion} className="grid gap-2">
                    <input type="hidden" name="question" value={q.id} />
                    <input type="hidden" name="listing" value={listingId} />
                    <ConfirmButton className="btn btn-ghost justify-self-start" label="Remove the question" confirmLabel="Yes, remove it" />
                  </AdActForm>
                )}
              </Box>
            </li>
          ))}
        </ul>
      )}
      {canAsk && (
        <AdActForm action={askQuestion} clear>
          <input type="hidden" name="listing" value={listingId} />
          <Field label="Ask a question everyone can read" htmlFor="q-body">
            <TextArea id="q-body" name="body" rows={2} maxLength={TEXT.long} required />
          </Field>
          <Button type="submit" variant="secondary" className="justify-self-start">Post the question</Button>
        </AdActForm>
      )}
    </Section>
  );
}
