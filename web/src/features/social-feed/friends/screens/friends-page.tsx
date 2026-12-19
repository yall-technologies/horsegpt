import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "../../posts/states";
import { myFriendships, type FriendRow } from "../friend-data";
import { RowAct } from "../friend-bits";

export const friendsMetadata: Metadata = { title: "Friends" };

// W32: friend requests to answer, requests I sent, and my friends.
export async function FriendsScreen() {
  const me = await getMe();
  if (!me) redirect("/login");
  const all = await myFriendships(me.userId);
  if (all.state === "error") return <LoadFailed what="your friends" href="/friends" />;
  const incoming = all.rows.filter((f) => f.status === "pending" && f.incoming);
  const sent = all.rows.filter((f) => f.status === "pending" && !f.incoming);
  const friends = all.rows.filter((f) => f.status === "accepted");
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Friends" sub="Friends see posts you share with friends only. Following stays separate." />
      <div className="flex flex-wrap gap-3"><Link href="/lists" className="font-semibold underline">Inner Circle and lists</Link><Link href="/feed?show=friends" className="font-semibold underline">Friends feed</Link></div>
      {incoming.length > 0 && <Group title="Requests for you" rows={incoming} act={(f) => <><RowAct kind="friend" fields={{ do: "accept", row: f.id }} label="Accept" /><RowAct kind="friend" fields={{ do: "end", row: f.id }} label="Decline" /></>} />}
      {sent.length > 0 && <Group title="Requests you sent" rows={sent} act={(f) => <RowAct kind="friend" fields={{ do: "end", row: f.id }} label="Cancel" />} />}
      {friends.length === 0 ? (
        <EmptyState icon="user" title="No friends yet" body="Open someone's member page and tap Add friend." action={{ label: "Find people", href: "/people" }} />
      ) : <Group title={`Friends (${friends.length})`} rows={friends} act={(f) => <RowAct kind="friend" fields={{ do: "end", row: f.id }} label="Unfriend" danger />} />}
    </div>
  );
}

function Group({ title, rows, act }: { title: string; rows: FriendRow[]; act: (f: FriendRow) => React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2>{title}</h2>
      <ul className="grid gap-2">
        {rows.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card px-3.5 py-2">
            {f.handle ? <Link href={`/members/${f.handle}`} className="font-semibold">{f.name}</Link> : <strong>{f.name}</strong>}
            <div className="flex flex-wrap gap-1">{act(f)}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
