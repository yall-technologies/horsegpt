import type { Metadata } from "next";
import Link from "next/link";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { TzCookie } from "@/components/care/tz-cookie";
import { AssignedRow, ChoreForm, InviteForm, MemberCard, type Person } from "@/components/barn/team-forms";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Card, EmptyState, ErrorState, PageHeader, Tabs } from "@/components/ui";
import { teamPowers } from "@/lib/barn-team";
import { dayShort, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { assignedItems, barnTeam, listChecklists, me as whoAmI, myBarns } from "@/lib/data/barn-team";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Barn team" };

type SP = { tab?: string; barn?: string };

// The barn team, the chores people are assigned, and "Assigned to me". Backend: lib/data/barn-team.ts.
export default async function BarnPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = sp.tab === "chores" || sp.tab === "mine" ? sp.tab : "team";
  const tz = await getTz();
  const today = todayIn(tz);
  const [barns, meId] = await Promise.all([myBarns(), whoAmI()]);
  const list = barns.rows;
  const barn = list.find((b) => b.barn_id === sp.barn) ?? list[0] ?? null;
  const q = (extra: string) => `/barn/team?${barn ? `barn=${barn.barn_id}&` : ""}${extra}`;
  const tabs = [
    { key: "team", label: "Team", href: q("tab=team") },
    { key: "chores", label: "Chores", href: q("tab=chores") },
    { key: "mine", label: "Assigned to me", href: q("tab=mine") },
  ];
  const powers = barn ? teamPowers(barn) : { owner: false, manage: false, team: false, edit: false };
  const team = barn && powers.team ? await barnTeam(barn.barn_id) : { rows: [], state: "ok" as const };
  const people: Person[] = team.rows.map((t) => ({ userId: t.user_id, name: t.display_name }));

  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Barn team" sub="Who is on your barn, what each person can see, and who is doing which chore." />
      <BarnTabs current="team" />
      {barns.state === "missing" ? <NotSwitchedOn what="Barn teams" /> : (
        <>
          {list.length > 1 && (
            <nav aria-label="Pick a barn" className="mb-3 flex flex-wrap gap-2">
              {list.map((b) => (
                <Link key={b.barn_id} href={`/barn/team?barn=${b.barn_id}&tab=${tab}`} aria-current={b.barn_id === barn?.barn_id ? "page" : undefined}
                  className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${b.barn_id === barn?.barn_id ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>
                  {b.name}
                </Link>
              ))}
            </nav>
          )}
          <Tabs label="Barn team sections" items={tabs} current={tab} />
          {barns.state === "error" && <ErrorState title="Your barns didn't load." body="It may be a weak signal. Reload the page to try again." />}
          {tab === "mine" ? <Mine meId={meId} people={people} tz={tz} />
            : !barn ? (
              barns.state === "error" ? null : (
                <EmptyState icon="farm" title="You're not on a barn team yet"
                  body={<>If someone invited you, open the link they sent. To start a team of your own, set up a farm or business on your <Link href="/profiles">profiles page</Link>.</>} />
              )
            ) : tab === "team" ? (
              <TeamTab barn={barn} powers={powers} team={team} meId={meId} />
            ) : (
              <ChoresTab barn={barn} powers={powers} people={people} meId={meId} today={today} tz={tz} />
            )}
        </>
      )}
    </>
  );
}

async function TeamTab({ barn, powers, team, meId }: { barn: Awaited<ReturnType<typeof myBarns>>["rows"][number]; powers: ReturnType<typeof teamPowers>; team: Awaited<ReturnType<typeof barnTeam>>; meId: string | null }) {
  if (!powers.team) {
    return <EmptyState icon="user" title={`You're on ${barn.name}`} body="Owners, managers and staff see the full team list. You can see the shared calendar and the horses you have access to." />;
  }
  return (
    <div className="grid gap-6">
      {team.state === "error" && <ErrorState title="The team didn't load." body="Reload the page to try again." />}
      <section aria-labelledby="h-team" className="grid gap-3">
        <h2 id="h-team">{barn.name}: {team.rows.length} {team.rows.length === 1 ? "person" : "people"}</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {team.rows.map((t) => (
            <MemberCard key={t.user_id} isMe={t.user_id === meId} canManage={powers.manage} owner={powers.owner}
              m={{ memberId: t.member_id, userId: t.user_id, name: t.display_name, role: t.role, health: t.can_see_health, money: t.can_see_money, edit: t.can_edit, all: t.all_horses, acts: t.acts_for_owner }} />
          ))}
        </ul>
      </section>
      {powers.manage ? (
        <Card className="grid gap-3">
          <h2>Invite someone</h2>
          <p className="text-muted">They need a HorseGPT account with the same email. You get a link to send them. It works once and ends after 7 days.</p>
          <InviteForm barn={barn.barn_id} owner={powers.owner} />
        </Card>
      ) : <p className="text-muted">Only the owner or a manager can invite people or change roles.</p>}
    </div>
  );
}

async function ChoresTab({ barn, powers, people, meId, today, tz }: { barn: Awaited<ReturnType<typeof myBarns>>["rows"][number]; powers: ReturnType<typeof teamPowers>; people: Person[]; meId: string | null; today: string; tz: string }) {
  const [items, lists] = await Promise.all([assignedItems({ onlyMine: false, barn: barn.barn_id, days: 30 }), listChecklists(barn.barn_id)]);
  const canAdd = powers.edit;
  return (
    <div className="grid gap-6">
      {items.state === "error" && <ErrorState title="The chores didn't load." body="Reload the page to try again." />}
      {canAdd ? (
        <Card className="grid gap-3">
          <h2>Add a chore</h2>
          <ChoreForm barn={barn.barn_id} people={people} checklists={lists.rows.map((c) => ({ id: c.id, name: c.name }))} today={today} me={meId} />
        </Card>
      ) : <p className="text-muted">Only people who can edit at this barn can add chores.</p>}
      <section aria-labelledby="h-assigned" className="grid gap-3">
        <h2 id="h-assigned">Assigned chores</h2>
        {items.rows.length === 0 && items.state !== "error" ? (
          <EmptyState icon="check" title="No assigned chores yet" body="Add a chore above and pick who it is for. It shows on the shared calendar too." />
        ) : (
          <ul className="grid gap-3">
            {items.rows.map((a) => <AssignedRow key={`${a.eventId}${a.originalAt}`} people={people} me={meId} canAssign={canAdd} mine={meId ? a.assignees.includes(meId) : false}
              a={{ eventId: a.eventId, originalAt: a.originalAt, title: a.title, when: when(a.occursAt, a.allDay, tz), horse: a.animalName, assignees: a.assignees, done: a.status === "done" }} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

async function Mine({ meId, people, tz }: { meId: string | null; people: Person[]; tz: string }) {
  const items = await assignedItems({ onlyMine: true, days: 60 });
  const open = items.rows.filter((a) => a.status !== "skipped" && a.status !== "cancelled");
  return (
    <div className="grid gap-3">
      {items.state === "error" && <ErrorState title="Your list didn't load." body="Reload the page to try again." />}
      {items.state === "missing" ? <NotSwitchedOn what="Assigned chores" />
        : open.length === 0 && items.state !== "error" ? (
          <EmptyState icon="check" title="Nothing is assigned to you" body={<>When someone gives you a chore, it shows up here and on your <Link href="/calendar">calendar</Link>.</>} />
        ) : (
          <ul className="grid gap-3">
            {open.map((a) => <AssignedRow key={`${a.eventId}${a.originalAt}`} people={people} me={meId} canAssign={false} mine
              a={{ eventId: a.eventId, originalAt: a.originalAt, title: a.title, when: when(a.occursAt, a.allDay, tz), horse: a.animalName, assignees: a.assignees, done: a.status === "done" }} />)}
          </ul>
        )}
    </div>
  );
}

const when = (iso: string, allDay: boolean, tz: string) => `${dayShort(ymdIn(iso, tz))}${allDay ? "" : ` at ${timeIn(iso, tz)}`}`;
