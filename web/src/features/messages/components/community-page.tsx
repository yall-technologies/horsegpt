import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { communityHome } from "../services/community-home";
import { groupsIRun } from "../services/groups-i-run";
import { communityAction } from "../actions/community-action";

export const communityMetadata: Metadata = { title: "Community" };

const RULE: Record<string, string> = { open: "Anyone can join", ask: "Ask to join", invite: "Invite only" };

// /messages/c/[id] (BarnLine M25): a club or circuit's home. Announcements (its page's updates) on top, then each
// group with Join (on the group's own page) or Open chat; the starter adds and takes out groups they run.
export async function CommunityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = <Link href="/messages/c" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Communities</Link>;
  const c = isUuid(id) ? await communityHome(id) : null;
  if (!c) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="chat" title="This community isn't here" body="It may have been taken down." /></div>;
  const mine = c.mine ? await groupsIRun() : [];
  const addable = mine.filter((g) => !c.groups.some((x) => x.id === g.id));
  const hidden = (group: string, add: boolean) => <><input type="hidden" name="community" value={c.id} /><input type="hidden" name="group" value={group} /><input type="hidden" name="add" value={add ? "1" : "0"} /></>;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}</div>
      <header className="grid gap-1"><h1 className="text-[24px]">{c.name}</h1>{c.about && <p className="long-text text-muted">{c.about}</p>}</header>
      {c.page && (
        <Link href={`/messages/p/${c.page.id}`} className="flex min-h-12 items-center justify-between rounded-[14px] border border-line bg-card px-4 font-semibold">
          <span>Announcements <span className="font-normal text-muted">from {c.page.name}</span></span><Icon name="chevronRight" size={18} /></Link>
      )}
      <section className="grid gap-2" aria-label="Groups">
        <h2 className="text-[18px]">Groups</h2>
        {c.groups.length === 0 ? <p className="text-muted">This community has no groups yet.</p> : (
          <ul className="grid gap-2">
            {c.groups.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card p-3">
                <span className="grid"><span className="font-semibold">{g.name}</span>
                  <span className="text-[14px] text-muted"><span className="num">{g.members}</span> {g.members === 1 ? "member" : "members"} · {RULE[g.join_rule] ?? ""}</span></span>
                <span className="flex flex-wrap gap-2">
                  {g.in_it ? <Link href={`/messages/g/${g.id}`} className="btn btn-secondary min-h-11">Open chat</Link>
                    : <Link href={`/groups/${g.slug}`} className="btn btn-primary min-h-11">Join the {g.name} group</Link>}
                  {c.mine && <form action={communityAction}>{hidden(g.id, false)}<button type="submit" className="btn btn-ghost min-h-11">Take out</button></form>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {c.mine && addable.length > 0 && (
        <section className="grid gap-2" aria-label="Add a group">
          <h2 className="text-[18px]">Add a group you run</h2>
          <ul className="grid gap-2">{addable.map((g) => (
            <li key={g.id}><form action={communityAction} className="flex items-center justify-between gap-2 rounded-[14px] border border-line bg-card p-3">
              {hidden(g.id, true)}<span className="font-semibold">{g.name}</span><button type="submit" className="btn btn-secondary min-h-11">Add</button></form></li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
