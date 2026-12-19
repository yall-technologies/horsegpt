import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { LoadFailed } from "../../posts/states";
import { myLists } from "../friend-data";
import { MakeList } from "../friend-bits";

export const listsMetadata: Metadata = { title: "Inner Circle and lists" };
const ABOUT = { inner_circle: "Share a post with just these people.", favorites: "Their posts get their own feed view.", custom: "Share with this list or read it as a feed." };

// W32: Inner Circle, Favorites and custom lists. Lists are private to their owner.
export async function ListsScreen() {
  const lists = await myLists();
  if (lists.state === "error") return <LoadFailed what="your lists" href="/lists" />;
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Inner Circle and lists" sub="Only you see your lists. People aren't told they're on one." />
      <ul className="grid gap-2">
        {lists.rows.map((l) => (
          <li key={l.id}>
            <Link href={`/lists/${l.id}`} className="grid gap-0.5 rounded-[14px] border border-line bg-card px-3.5 py-3">
              <span className="font-semibold">{l.name} <span className="font-normal text-muted">· {l.count}</span></span>
              <span className="text-[14.5px] text-muted">{ABOUT[l.kind]}</span>
            </Link>
          </li>
        ))}
      </ul>
      <MakeList />
    </div>
  );
}
