import { getTz } from "@core/config/tz";
import { Fold } from "@core/desk/bits";
import { dayOf } from "@core/desk/days";
import { Listing } from "@core/desk/listing";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { pageQuestions, type Question } from "../data/questions";
import { AnswerForm } from "./answer-form";
import { StudioFrame, type StudioQuery } from "./studio-frame";

const WORDS = { open: "Waiting", answered: "Answered", closed: "Closed" } as const;

function QuestionCard({ q, page, tz, drafts }: { q: Question; page: string; tz: string; drafts: boolean }) {
  const form = <AnswerForm page={page} question={q.id} answer={q.answer} shown={q.show_public} drafts={drafts} />;
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="min-w-0 flex-1 text-[18px] long-text">{q.question}</h2><Badge tone={q.status === "open" ? "warn" : "neutral"}>{WORDS[q.status]}</Badge></div>
      <p className="text-[14.5px] text-muted">{q.who ?? "A member"}, {dayOf(q.asked_at, tz)}</p>
      {q.answer && <p className="whitespace-pre-wrap long-text">{q.answer}</p>}
      {q.answer && <p className="text-[14.5px] text-muted">{q.show_public ? "Shown on your page" : "Only they can see it"}</p>}
      {q.status === "open" ? form : <Fold title={q.answer ? "Change the answer" : "Answer after all"}>{form}</Fold>}
    </Card>
  );
}

export async function QuestionsPage({ searchParams }: StudioQuery) {
  const query = await searchParams;
  return (
    <StudioFrame query={query} tab="questions" title="Questions" sub="What people asked on your page. They get a notice when you answer." needs="questions">
      {async (page, on) => {
        const [list, tz] = await Promise.all([pageQuestions(page.id), getTz()]);
        return (
          <Listing state={list.state} count={list.rows.length} what="Your questions" icon="help" empty="Nobody has asked yet" hint="Members ask from your page. The newest question shows here first.">
            <ul className="grid gap-3">{list.rows.map((q) => <li key={q.id}><QuestionCard q={q} page={page.id} tz={tz} drafts={on.aiAnswers} /></li>)}</ul>
          </Listing>
        );
      }}
    </StudioFrame>
  );
}
