import { ActionForm } from "@/components/community/action-form";
import { confirmResults } from "../actions/confirm-results";
import type { Confirms } from "../data/races";
import type { Race } from "../domain/race";

/** Where the results came from, and, for typed ones, other members saying whether they're right. */
export function ConfirmResults({ race, counts, userId }: { race: Race; counts: Confirms | null; userId: string }) {
  if (race.source === "show") return <p className="font-semibold">Official results from the show.</p>;
  const typist = race.results_by === userId;
  const mayAnswer = !typist && race.created_by !== userId;
  return (
    <div className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <p>Results typed by a member.{counts && ` ${counts.agree} of ${counts.needed} members confirmed.`}{counts && counts.disagree > 0 && ` ${counts.disagree} said they are wrong.`}</p>
      {typist && counts && counts.agree < counts.needed && <p className="text-muted">Your own points count once another member confirms these results.</p>}
      {mayAnswer && counts && counts.mine === null && (
        <div className="flex flex-wrap items-start gap-2">
          <ActionForm action={confirmResults} submit="They&rsquo;re right" variant="secondary" hidden={{ card: race.id, agrees: "1" }} />
          <ActionForm action={confirmResults} submit="They&rsquo;re wrong" variant="ghost" hidden={{ card: race.id, agrees: "0" }} />
        </div>
      )}
      {mayAnswer && counts && counts.mine !== null && <p role="status" className="text-muted">{counts.mine ? "You said these results are right." : "You said these results are wrong."}</p>}
    </div>
  );
}
