import { Part, Rows } from "@core/desk/bits";
import { dayOf } from "@core/desk/days";
import { siteQuestions } from "../data/questions";

/** What members asked about a stallion on the website. Hidden while there is nothing. */
export async function QuestionList({ page, site, tz }: { page: string; site?: string; tz: string }) {
  const asked = await siteQuestions(page, site);
  if (asked.state === "error") return <p role="alert" className="error-box">Questions from members didn&rsquo;t load. Reload the page to try again.</p>;
  if (!asked.rows.length) return null;
  return (
    <Part id="questions" title="Questions about your stallion">
      <Rows label="Questions, newest first">
        {asked.rows.map((q) => <li key={q.id} className="grid gap-1 p-4"><p className="text-[14.5px] text-muted long-text">{q.who}, {dayOf(q.created_at, tz)}</p><p className="whitespace-pre-wrap long-text">{q.question}</p></li>)}
      </Rows>
    </Part>
  );
}
