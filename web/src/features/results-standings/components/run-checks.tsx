import { ActionForm } from "@/components/community/action-form";
import { WrongButton } from "@/components/community/wrong-sheet";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { saveVote } from "../actions/save-vote";
import { TRUST_LABEL, trustOf, type Votes } from "../domain/trust";

type Target = React.ComponentProps<typeof WrongButton>["target"];
const TONE = { confirmed: "ok", questioned: "warn", published: "neutral" } as const;

/** Is this result right? How many members say so, my own mark, and the form to report what's wrong. */
export function RunChecks({ token, votes, needed, open, target }: { token: string; votes: Votes; needed: number | null; open: boolean; target: Target }) {
  const trust = trustOf(votes, needed);
  return (
    <section aria-labelledby="right-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="right-h" className="flex flex-wrap items-center gap-2 text-[19px]"><span>Is this result right?</span><Badge tone={TONE[trust]}>{TRUST_LABEL[trust]}</Badge></h2>
      <p className="text-[15.5px]" data-testid="vote-counts"><span>Members who say it&apos;s right:</span> <strong className="num">{votes.right}</strong> · <span>wrong:</span> <strong className="num">{votes.wrong}</strong></p>
      {open && (
        <ActionForm key={votes.mine ?? "none"} action={saveVote} hidden={{ run: token, says: votes.mine === "right" ? "none" : "right" }} submit={votes.mine === "right" ? "Take my mark back" : "It's right"}
          variant="secondary" extraButtons={votes.mine === "wrong"
            ? <Button type="submit" name="says" value="none">Take my mark back</Button>
            : <Button type="submit" name="says" value="wrong">It&apos;s wrong</Button>} />
      )}
      <div className="flex flex-wrap items-center gap-2"><WrongButton label="Report what's wrong" target={target} /></div>
      <p className="text-[15px] text-muted">Your mark never changes the result. A report with proof goes to a person who checks it against the source.</p>
    </section>
  );
}
