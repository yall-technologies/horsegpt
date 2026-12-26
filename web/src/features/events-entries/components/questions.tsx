import { Badge } from "@core/ui/badge";
import { Field, TextArea } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { answerAction } from "../actions/answer";
import { askAction } from "../actions/ask";
import { dropQuestionAction } from "../actions/drop-question";
import type { Question } from "../data/event-more";
import { Section } from "./section";

export function Questions({ event, rows, hasOffice }: { event: { id: string; slug: string }; rows: Question[]; hasOffice: boolean }) {
  return (
    <Section id="questions" title="Questions and answers" sub={hasOffice ? "The show office gets a notice. Everyone can read the answer." : "This organizer isn't on HorseGPT yet, so other members answer. Call the organizer for anything that matters."}>
      {rows.length > 0 && (
        <ul className="grid gap-2">
          {rows.map((q) => (
            <li key={q.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
              <p className="font-semibold whitespace-pre-line long-text">{q.body}</p>
              <p className="text-[14.5px] text-muted">Asked by {q.mine ? "you" : q.asked_name}</p>
              {q.answer && <div className="grid gap-1 rounded-[12px] bg-side px-3 py-2"><p className="whitespace-pre-line long-text">{q.answer}</p>
                <p className="flex flex-wrap items-center gap-2 text-[14.5px] text-muted">{q.answered_name}{q.from_office && <Badge tone="teal">Show office</Badge>}</p></div>}
              {q.can_answer && (
                <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">{q.answer ? "Change the answer" : "Answer"}<span className="sr-only">: {q.body}</span></summary>
                  <EventForm action={answerAction} hidden={{ slug: event.slug, id: q.id }} submit="Post answer" variant="secondary" className="mt-2">
                    <Field label="Your answer" htmlFor={`qa-${q.id}`}><TextArea id={`qa-${q.id}`} name="answer" maxLength={1000} defaultValue={q.answer ?? ""} /></Field>
                  </EventForm></details>
              )}
              {q.can_drop && <EventForm action={dropQuestionAction} hidden={{ slug: event.slug, id: q.id }} variant="ghost" size="sm" inline submit={<>Take down<span className="sr-only">: {q.body}</span></>} />}
            </li>
          ))}
        </ul>
      )}
      <EventForm action={askAction} hidden={{ slug: event.slug, event: event.id }} submit="Post question" variant="secondary">
        <Field label="Ask about this event" htmlFor="q-body" hint="Everyone can read it. Don't put phone numbers here."><TextArea id="q-body" name="body" maxLength={500} placeholder="For example: Are there stalls with power?" /></Field>
      </EventForm>
    </Section>
  );
}
