import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { ResultsTabs } from "@/components/results/results-tabs";
import { eventHref, timeOrScore } from "@/components/results/format";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { answerQuestion } from "../actions/answer-question";
import { myGuesses, questionOf } from "../data/daily";
import { dayBefore, streakOf } from "../domain/daily-question";

const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto grid max-w-[760px] gap-5">
    <PageHeader title="Question of the day" sub="One real barrel race a day. For fun: no money, no prize." />
    <ResultsTabs current="question" />
    {children}
  </div>
);

export async function QuestionPage() {
  if (!(await readLiveFlag("results_daily_question"))) return <Frame><EmptyState icon="help" title="This is switched off right now" body="Your results are all still here." action={{ label: "My results", href: "/results" }} /></Frame>;
  const day = todayIn(await getTz());
  const [today, mine] = await Promise.all([questionOf(day), myGuesses()]);
  if (!today || !mine) return <Frame><ErrorState title="Today's question didn't load" body="Try again in a minute." /></Frame>;
  const q = today.question;
  const said = mine.find((g) => g.asked_on === day);
  const streak = streakOf(mine, dayBefore(day));
  return (
    <Frame>
      <section aria-labelledby="q-h" className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <h2 id="q-h" className="text-[21px] long-text">What time won {q.class_name} at {q.show}?</h2>
        {said ? (
          <>
            <p role="status" className="text-[18px] font-semibold">{said.was_right ? "You got it right." : "Not this time."}</p>
            <ul className="grid gap-2">
              {q.choices.map((c, i) => (
                <li key={i} className={`flex min-h-12 items-center justify-between gap-3 rounded-[12px] border px-4 num ${i === today.answer ? "border-ok-line bg-ok-soft font-bold" : "border-line"}`}>
                  {timeOrScore(c, null)}<span className="text-[15px]">{i === today.answer ? "The winning time" : i === said.choice ? "Your pick" : ""}</span>
                </li>
              ))}
            </ul>
            <p><Link href={eventHref(q.src, q.ref)} className="inline-flex min-h-12 items-center font-semibold underline">See the whole show</Link></p>
          </>
        ) : (
          <ActionForm action={answerQuestion} hidden={{ day }} submit="That's my pick">
            <fieldset className="grid gap-2"><legend className="sr-only">Pick a time</legend>
              {q.choices.map((c, i) => (
                <label key={i} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-4 text-[17px] num has-checked:border-teal has-checked:bg-soft">
                  <input type="radio" name="choice" value={i} className="h-5 w-5 accent-teal" />{timeOrScore(c, null)}
                </label>
              ))}
            </fieldset>
          </ActionForm>
        )}
      </section>
      <p className="text-[17px]"><span>Right in a row:</span> <strong className="num" data-testid="streak">{streak}</strong> · <span>answered:</span> <strong className="num">{mine.length}</strong></p>
    </Frame>
  );
}
