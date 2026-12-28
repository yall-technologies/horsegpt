import { getTz } from "@core/config/tz";
import { Fold } from "@core/desk/bits";
import { isId } from "@core/desk/form";
import { Listing } from "@core/desk/listing";
import { liveNumbers } from "@core/policy/live";
import { todayIn } from "@/lib/care-dates";
import { proHorses } from "../data/horses";
import { proPapers } from "../data/papers";
import { horseChoices } from "../domain/horses";
import { PaperCard } from "./paper-card";
import { PaperForm } from "./paper-form";
import { ProFrame, type ProQuery } from "./pro-frame";

export async function PapersPage({ searchParams }: ProQuery) {
  const query = await searchParams;
  return (
    <ProFrame asked={query.page} tab="papers" title="Papers" sub="Coggins tests, health certificates and other papers you issued." path="/pro/papers">
      {async ({ page }) => {
        const [papers, horses, tz, days] = await Promise.all([proPapers(page.id), proHorses(page.id), getTz(), liveNumbers(["pro_due_ahead_days"])]), today = todayIn(tz);
        const choices = horseChoices(horses.rows), name = (id: string) => horses.rows.find((h) => h.id === id)?.name ?? "Horse";
        return (
          <>
            {choices.length === 0 ? <p className="notice">Add a horse first. A paper is about one horse.</p>
              : <Fold title="Record a paper" open={isId(query.visit)}><PaperForm page={page.id} horses={choices} horse={query.horse} visit={isId(query.visit) ? query.visit : undefined} today={today} /></Fold>}
            <Listing state={papers.state} count={papers.rows.length} what="Your papers" icon="doc" empty="No papers yet" hint="Record a paper above and it will show here before it runs out.">
              <ul className="grid gap-3">{papers.rows.map((p) => <li key={p.id}><PaperCard paper={p} horse={name(p.pro_horse_id)} today={today} soon={days.pro_due_ahead_days} /></li>)}</ul>
            </Listing>
          </>
        );
      }}
    </ProFrame>
  );
}
