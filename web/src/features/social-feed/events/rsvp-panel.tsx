import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { memberNames } from "../people/member-names";
import { myFriendships } from "../friends/friend-data";
import { summary } from "./event-data";
import { InviteFriend, RsvpButtons } from "./rsvp-forms";

const NAMED = 3;

// Going, Interested, friends going and invite friends for one event. The Events app mounts this on its event page.
export async function RsvpPanel({ event }: { event: string }) {
  const me = await getMe();
  const s = await summary(event);
  if (!s || !me) return null;
  const [names, friends] = await Promise.all([memberNames(s.friends_going), myFriendships(me.userId)]);
  const going = s.friends_going.map((f) => names.get(f)?.name ?? "A member");
  return (
    <section className="grid gap-2" aria-label="Who's going">
      <RsvpButtons event={event} mine={s.mine} />
      <p className="text-[15px]"><span className="num">{s.going}</span> going · <span className="num">{s.interested}</span> interested</p>
      {going.length > 0 && <p className="text-[15px]">{going.slice(0, NAMED).join(", ")}{going.length > NAMED ? ` and ${going.length - NAMED} more you know` : ""} going</p>}
      <InviteFriend event={event} friends={friends.rows.filter((f) => f.status === "accepted").map((f) => ({ id: f.other, name: f.name }))} />
      <Link href={`/feed/event/${event}`} className="inline-flex min-h-12 items-center font-semibold">Event posts and who&rsquo;s going</Link>
    </section>
  );
}
