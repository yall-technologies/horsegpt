import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../../domain/social-core";
import { LoadFailed } from "../../posts/states";
import { listPeople, myLists } from "../friend-data";
import { AddToList, RowAct } from "../friend-bits";

export const listIdMetadata: Metadata = { title: "List" };

// W32: one list: its people, add and take off, read it as a feed, delete a custom list.
export async function ListIdScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = <Link href="/lists" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Lists</Link>;
  const lists = isUuid(id) ? await myLists() : null;
  const list = lists?.rows.find((l) => l.id === id);
  if (!list) return <div className="mx-auto grid max-w-[680px] gap-3">{back}<EmptyState icon="user" title="This list isn't here" body="It was deleted, or it's someone else's." action={{ label: "Your lists", href: "/lists" }} /></div>;
  const people = await listPeople(id);
  const feed = list.kind === "favorites" ? "/feed?show=favorites" : `/feed?show=list&list=${id}`;
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      {back}
      <h1>{list.name}</h1>
      <Link href={feed} className="font-semibold underline">Read their posts</Link>
      <AddToList list={id} />
      {people.state === "error" ? <LoadFailed what="this list" href={`/lists/${id}`} /> : people.rows.length === 0 ? (
        <p className="text-muted">No one on this list yet.</p>
      ) : (
        <ul className="grid gap-2">
          {people.rows.map((p) => (
            <li key={p.member} className="flex items-center justify-between gap-2 rounded-[14px] border border-line bg-card px-3.5 py-2">
              {p.handle ? <Link href={`/members/${p.handle}`} className="font-semibold">{p.name}</Link> : <strong>{p.name}</strong>}
              <RowAct kind="list" fields={{ do: "take", list: id, member: p.member }} label="Take off" />
            </li>
          ))}
        </ul>
      )}
      {list.kind === "custom" && <RowAct kind="list" fields={{ do: "drop", list: id }} label="Delete this list" danger />}
    </div>
  );
}
