import { ButtonLink } from "@core/ui/button";
import { liveNumbers } from "@core/policy/live";
import { myPeople } from "../data/people";

/** Shows until a member has enough friends for the feed to be worth opening. The number is an Admin setting. */
export async function FriendsGoal() {
  const [people, { social_friends_goal: goal }] = await Promise.all([myPeople(), liveNumbers(["social_friends_goal"])]);
  const friends = people.rows.filter((p) => p.friend).length;
  if (people.state !== "ok" || friends >= goal) return null;
  return (
    <section aria-labelledby="goal-h" className="grid gap-2 rounded-[16px] border border-line bg-side p-4">
      <h2 id="goal-h" className="text-[17px]">Find {goal} friends</h2>
      <p className="text-[15px] text-muted">You have <strong className="num">{friends}</strong>. A friend is someone you follow who follows you back.</p>
      <progress max={goal} value={friends} aria-label={`${friends} of ${goal} friends`} className="h-2.5 w-full accent-teal" />
      <div className="flex flex-wrap gap-2"><ButtonLink href="/people" size="sm" icon="search">Find people</ButtonLink><ButtonLink href="/invite" size="sm" icon="invite">Invite a friend</ButtonLink></div>
    </section>
  );
}
