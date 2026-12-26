import Link from "next/link";
import { initials } from "@/lib/social-core";
import { Avatar } from "@core/ui/avatar";
import { buttonClass } from "@core/ui/button";
import { friendAsk } from "../actions/friend-ask";
import { friendAsks } from "../data/friends";
import { QuickForm } from "./quick-form";

const Answer = ({ who, name, what, label, main }: { who: string; name: string; what: string; label: string; main?: boolean }) => (
  <QuickForm action={friendAsk} hidden={{ person: who, what }}><button type="submit" className={buttonClass(main ? "primary" : "secondary", "sm")}>{label}<span className="sr-only">: {name}</span></button></QuickForm>
);

/** Friend requests waiting for an answer. Nothing shows when there are none. */
export async function FriendAsks() {
  const asks = await friendAsks();
  if (!asks.length) return null;
  return (
    <section aria-labelledby="asks-h" className="grid gap-2"><h2 id="asks-h" className="text-[18px]">Friend requests</h2>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{asks.map((a) => (
        <li key={a.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3"><Avatar initials={initials(a.name)} size={44} />
          <span className="min-w-0 flex-1 basis-40">{a.handle ? <Link href={`/members/${a.handle}`} className="font-semibold text-ink">{a.name}</Link> : <strong>{a.name}</strong>}<span className="block text-[14.5px] text-muted">{a.by_me ? "You asked. Waiting for them." : "Wants to be friends"}</span></span>
          {a.by_me ? <Answer who={a.user_id} name={a.name} what="take_back" label="Take it back" /> : <div className="flex gap-2"><Answer who={a.user_id} name={a.name} what="yes" label="Yes" main /><Answer who={a.user_id} name={a.name} what="no" label="No" /></div>}</li>))}</ul>
    </section>
  );
}

/** On a member's page: ask to be friends, answer them, or see that you are. */
export async function FriendButton({ user, name, friends }: { user: string; name: string; friends: boolean }) {
  if (friends) return <span className="inline-flex min-h-12 items-center text-[15px] text-muted">You&rsquo;re friends</span>;
  const a = (await friendAsks()).find((x) => x.user_id === user);
  return a ? (a.by_me ? <Answer who={user} name={name} what="take_back" label="Friend request sent. Take it back" /> : <Answer who={user} name={name} what="yes" label="Say yes to being friends" main />) : <Answer who={user} name={name} what="ask" label="Ask to be friends" />;
}
