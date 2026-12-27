import "server-only";
import { liveNumbers } from "@core/policy/live";
import { mayReport, reasonWords, talkUntil, type CaseNote, type Deal } from "../domain/deal-state";
import { readRows } from "../data/call";
import { CaseTalk } from "./case-talk";
import { CaseMoveForm, NoteForm, ReportForm } from "./deal-forms";
import { Section } from "./section";

// Buyer and seller talk first. After the set hours either side can ask HorseGPT; a card sale reaches staff at once.
export async function DealProblem({ deal, when }: { deal: Deal; when: (iso: string | Date) => string }) {
  const notes = await readRows<CaseNote>("market_case_list", { p_order: deal.id });
  const party = deal.side !== "staff";
  if (!deal.problem_at && !notes.rows.length && !notes.failed && !deal.quiet && !mayReport(deal)) return null;
  const hours = deal.problem_at ? (await liveNumbers(["deal_talk_hours"])).deal_talk_hours : 0;
  const ends = deal.problem_at ? talkUntil(deal.problem_at, hours) : null;
  return (
    <Section id="problem" title={deal.problem_at ? "The problem" : "Problems"}>
      {deal.problem_at && deal.problem_reason && <p className="max-w-prose whitespace-pre-line long-text">{reasonWords(deal.problem_reason, deal.quiet)}</p>}
      {notes.failed ? <p role="alert">The talk didn&rsquo;t load. Refresh to try again.</p> : <CaseTalk notes={notes.rows} when={when} />}
      {deal.problem_at && party && (
        <>
          {!deal.quiet && <NoteForm order={deal.id} />}
          {deal.status === "paid" ? <p>HorseGPT staff can see this and will decide if you can&rsquo;t.</p>
            : deal.staff_asked_at ? <p>HorseGPT has been asked. You&rsquo;ll get a notice with the answer.</p>
            : ends ? <p><span>Talk it over first. You can ask HorseGPT after</span> <span>{when(ends)}</span></p>
            : <CaseMoveForm order={deal.id} sorted={false} />}
          {deal.problem_mine && <CaseMoveForm order={deal.id} sorted />}
        </>
      )}
      {deal.quiet && !deal.problem_at && <p>If something went wrong, your parent or guardian can report it from their account.</p>}
      {mayReport(deal) && <ReportForm order={deal.id} />}
    </Section>
  );
}
