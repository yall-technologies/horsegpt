import { learnProblemText, monthlyWords } from "@features/plans-billing";
import { buttonClass, ButtonLink } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Icon } from "@core/ui/icons";
import { membershipCard } from "../data/memberships";
import { moreSwitches } from "../data/more-switches";

/** Joining somebody's monthly membership, or leaving it. It uses the same payment page as Learn. Nothing shows while it is switched off, except the way out for whoever already pays. */
export async function MembershipBox({ creator, back, group, problem }: { creator: string; back: string; group?: string; problem?: string }) {
  const [card, on] = await Promise.all([membershipCard(creator), moreSwitches()]);
  if (!card || (!on.members && (!card.paid || card.mine))) return null;
  const hidden = <><input type="hidden" name="creator" value={creator} /><input type="hidden" name="back" value={back} /></>;
  if (card.mine) return <ButtonLink href="/learn/earnings" size="sm" icon="wallet" className="justify-self-start">My price and members ({monthlyWords(card.monthly_cents)})</ButtonLink>;
  return (
    <section aria-label={`Membership with ${card.name}`} className="grid gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4">
      <h2 className="flex items-center gap-2 text-[17px]"><Icon name="lock" size={20} />{card.paid ? `You're a paying member of ${card.name}` : group ? `${group} is for ${card.name}'s paying members` : `Join ${card.name}`}</h2>
      {card.blurb && <p className="long-text">{card.blurb}</p>}
      {!card.paid && !group && card.posts > 0 && <p className="text-[15px]"><span className="num">{card.posts}</span> {card.posts === 1 ? "post" : "posts"} for members only.</p>}
      {problem && <p role="alert" className="error-box">{learnProblemText(problem)}</p>}
      {card.paid ? <form action="/api/learn/cancel" method="post">{hidden}<ConfirmButton label="Cancel membership" confirmLabel="Tap again to cancel" className={buttonClass("secondary", "sm")} /></form>
        : <form action="/api/learn/join" method="post" className="grid gap-1">{hidden}<button type="submit" className={buttonClass("primary", "md", "justify-self-start")}>Join for {monthlyWords(card.monthly_cents)}</button><p className="text-[14.5px]">You pay each month until you cancel. You can cancel any time.</p></form>}
    </section>
  );
}
