import Link from "next/link";
import { LoadFailed } from "@/components/social/states";
import { initials } from "@/lib/social-core";
import { Avatar } from "@core/ui/avatar";
import { buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { EmptyState } from "@core/ui/empty-state";
import { Icon, type IconName } from "@core/ui/icons";
import { Tabs } from "@core/ui/tabs";
import { dropList } from "../actions/drop-list";
import { markFollow } from "../actions/mark-follow";
import { putOnList } from "../actions/put-on-list";
import { saveList } from "../actions/save-list";
import { myLists, myPeople, type PeopleList, type Person } from "../data/people";
import { FeedFrame } from "./feed-frame";
import { QuickForm } from "./quick-form";

function Mark({ p, what, on, icon, label }: { p: Person; what: "favorite" | "alerts"; on: boolean; icon: IconName; label: string }) {
  return (
    <QuickForm action={markFollow} hidden={{ target: p.user_id, what, on: on ? "0" : "1" }}>
      <button type="submit" aria-pressed={on} aria-label={`${label}: ${p.name}`} className={buttonClass(on ? "gold" : "secondary", "sm")}><Icon name={icon} size={18} />{label}</button>
    </QuickForm>
  );
}

function PersonRow({ p, list }: { p: Person; list: PeopleList | null }) {
  const onList = list !== null && p.lists.includes(list.id);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar initials={initials(p.name)} size={44} />
      <span className="min-w-0 flex-1 basis-40">{p.handle ? <Link href={`/members/${p.handle}`} className="font-semibold text-ink">{p.name}</Link> : <span className="font-semibold">{p.name}</span>}
        <span className="block text-[14.5px] text-muted">{p.friend ? "Friend" : p.i_follow ? "You follow them" : "Follows you"}</span></span>
      {list ? (
        <QuickForm action={putOnList} hidden={{ list: list.id, person: p.user_id, on: onList ? "0" : "1" }}><button type="submit" aria-pressed={onList} aria-label={`${onList ? "Take off" : "Add"} ${p.name}`} className={buttonClass(onList ? "secondary" : "primary", "sm")}>{onList ? "On the list" : "Add"}</button></QuickForm>
      ) : p.i_follow && <div className="flex flex-wrap gap-2"><Mark p={p} what="favorite" on={p.favorite} icon="star" label="Favorite" /><Mark p={p} what="alerts" on={p.bell} icon="bell" label="Tell me" /></div>}
    </li>
  );
}

const NewList = ({ inner }: { inner: boolean }) => (
  <div className="flex flex-wrap items-end gap-3 rounded-[16px] border border-line bg-side p-4">
    <QuickForm action={saveList} hidden={{}} className="min-w-0 flex-1 basis-60"><label htmlFor="list-name" className="font-semibold">New list</label>
      <div className="flex gap-2"><input id="list-name" name="name" maxLength={40} required placeholder="Barn crew" className="input min-h-12 min-w-0 flex-1" /><button type="submit" className={buttonClass("primary", "sm")}>Make it</button></div></QuickForm>
    {!inner && <QuickForm action={saveList} hidden={{ inner: "1" }}><button type="submit" className={buttonClass("secondary", "sm")}>Start an Inner Circle</button></QuickForm>}
  </div>
);

/** The people I follow and who follow me: favorites, who to be told about, and lists to share posts with. */
export async function PeoplePage({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  const [q, people, lists] = await Promise.all([searchParams, myPeople(), myLists()]);
  const list = lists.rows.find((l) => l.id === q.list) ?? null;
  return (
    <FeedFrame title="My people" sub="Favorites come first in their own tab. A list is for sharing a post with just a few people; nobody is told they're on one.">
      <Tabs label="Lists" current={list?.id ?? "all"} items={[{ key: "all", label: "Everyone", href: "/feed/people" }, ...lists.rows.map((l) => ({ key: l.id, label: l.name, href: `/feed/people?list=${l.id}` }))]} />
      {!list && <NewList inner={lists.rows.some((l) => l.is_inner)} />}
      {people.state !== "ok" ? <LoadFailed what="your people" href="/feed/people" /> : people.rows.length === 0
        ? <EmptyState icon="user" title="Nobody here yet" body="People you follow and people who follow you show here." action={{ label: "Find people", href: "/people" }} />
        : <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{people.rows.map((p) => <PersonRow key={p.user_id} p={p} list={list} />)}</ul>}
      {list && <QuickForm action={dropList} hidden={{ list: list.id }}><ConfirmButton label={`Delete ${list.name}`} confirmLabel="Tap again to delete the list" className={buttonClass("danger", "sm")} /></QuickForm>}
    </FeedFrame>
  );
}
