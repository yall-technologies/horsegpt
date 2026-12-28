import { joinGroupAction } from "@/app/(app)/groups/actions";
import { Button } from "@core/ui/button";
import type { OneLeague } from "../data/leagues";

/** Join through the group underneath, for somebody who isn't in yet. */
export function LeagueJoin({ league: l }: { league: OneLeague }) {
  if (l.join_rule === "invite") return <p className="rounded-[12px] border border-line bg-side px-3 py-2.5">Invite only: ask someone in it to invite you.</p>;
  return (
    <form action={joinGroupAction}>
      <input type="hidden" name="group" value={l.group_id} />
      <input type="hidden" name="slug" value={l.slug} />
      <Button type="submit" variant="primary" icon="plus">{l.join_rule === "ask" ? "Ask to join" : "Join"}</Button>
    </form>
  );
}
