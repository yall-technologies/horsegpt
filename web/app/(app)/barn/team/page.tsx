import type { Metadata } from "next";
import Link from "next/link";
import { BarnTop } from "@/components/barn/barn-top";
import { TzCookie } from "@/components/care/tz-cookie";
import { AssignedRow, ChoreForm, InviteForm, MemberCard, type Person } from "@/components/barn/team-forms";
import { ClockCard, HandoffBox, ShiftWeek } from "@/components/barn/team-deep";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Card, EmptyState, ErrorState, PageHeader, Tabs } from "@core/ui";
import { teamPowers } from "@/lib/barn-team";
import { addDays, dayShort, startOfWeek, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { ROLE_TABLE, hm as hoursWords } from "@/lib/barn-hours";
import { weekHours } from "@/lib/barn-hours";
import { choreSeries, clockOpen, listHandoffs, listShifts, nameMap, timeEntries } from "@/lib/data/barn-deep";
import { feedBoard, listAssignments, listPlaces } from "@/lib/data/barn";
import { visitScope } from "@/lib/data/barn-scope";
import { callName, listHorses } from "@/lib/data/care";
import { currentStays } from "@/lib/barn-map";
import { feedLineWords } from "@/lib/feed-deep";
import { assignedItems, barnTeam, listChecklists, me as whoAmI, myBarns } from "@/lib/data/barn-team";
import { choreKey, choreSlots, HoursExtras, ShiftExtras, TeamAdd, teamSlots } from "@features/barn-manager/server";
import { workPick } from "@/lib/data/work-barn";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Barn team" };

type SP = { tab?: string; barn?: string; week?: string };

// The barn team, the chores people are assigned, and "Assigned to me". Backend: lib/data/barn-team.ts.
export default async function BarnPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const TABS = ["team", "chores", "mine", "shifts", "hours", "visit"];
  const tz = await getTz();
  const today = todayIn(tz);
  const [barns, meId] = await Promise.all([myBarns(), whoAmI()]);
  const list = barns.rows;
  const barn = await workPick(list, sp.barn);
  const visitor = barn?.my_role === "vet" || barn?.my_role === "farrier";
  const tab = sp.tab && TABS.includes(sp.tab) ? sp.tab : visitor ? "visit" : "team";
  const week = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? startOfWeek(sp.week) : startOfWeek(today);
  const q = (extra: string) => `/barn/team?${barn ? `barn=${barn.barn_id}&` : ""}${extra}`;
  const tabs = visitor ? [{ key: "visit", label: "Visit sheet", href: q("tab=visit") }, { key: "team", label: "Team", href: q("tab=team") }, { key: "mine", label: "Assigned to me", href: q("tab=mine") }] : [
    { key: "team", label: "Team", href: q("tab=team") },
    { key: "chores", label: "Chores", href: q("tab=chores") },
    { key: "mine", label: "Assigned to me", href: q("tab=mine") },
    { key: "shifts", label: "Shifts", href: q("tab=shifts") },
    { key: "hours", label: "Hours", href: q("tab=hours") },
  ];
  const powers = barn ? teamPowers(barn) : { owner: false, manage: false, team: false, edit: false };
  const team = barn && powers.team ? await barnTeam(barn.barn_id) : { rows: [], state: "ok" as const };
  const people: Person[] = team.rows.map((t) => ({ userId: t.user_id, name: t.display_name }));
  const hands = people.filter((p) => team.rows.some((t) => t.user_id === p.userId && t.role !== "client"));

  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Barn team" sub="Who is on your barn, what each person can see, and who is doing which chore." />
      <BarnTop current="team" />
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
          {tab === "mine" ? <Mine meId={meId} people={people} tz={tz} today={today} barn={barn?.barn_id ?? null} />
            : !barn ? (
              barns.state === "error" ? null : (
                <EmptyState icon="farm" title="You're not on a barn team yet"
                  body={<>If someone invited you, open the link they sent. To start a team of your own, set up a farm or business on your <Link href="/profiles">profiles page</Link>.</>} />
              )
            ) : tab === "team" ? (
              <TeamTab barn={barn} powers={powers} team={team} meId={meId} />
            ) : tab === "shifts" ? (
              <ShiftsTab tz={tz} barn={barn.barn_id} powers={powers} people={hands} meId={meId} week={week} today={today} />
            ) : tab === "hours" ? (
              <HoursTab today={today} barn={barn.barn_id} powers={powers} week={week} tz={tz} meId={meId} />
            ) : tab === "visit" ? (
              <VisitTab barn={barn.barn_id} today={today} />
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
  const who = { barn: barn.barn_id, owner: powers.owner, manage: powers.manage, me: meId };
  const slots = await teamSlots(who);
  return (
    <div className="grid gap-6">
      {team.state === "error" && <ErrorState title="The team didn't load." body="Reload the page to try again." />}
      <section aria-labelledby="h-team" className="grid gap-3">
        <h2 id="h-team">{barn.name}: {team.rows.length} {team.rows.length === 1 ? "person" : "people"}</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {team.rows.map((t) => (
            <MemberCard key={t.user_id} extra={slots[t.user_id]} isMe={t.user_id === meId} canManage={powers.manage} owner={powers.owner}
              m={{ memberId: t.member_id, userId: t.user_id, name: t.display_name, role: t.role, health: t.can_see_health, money: t.can_see_money, edit: t.can_edit, all: t.all_horses, acts: t.acts_for_owner, healthAreas: t.health_areas ?? [] }} />
          ))}
        </ul>
      </section>
      <TeamAdd {...who} />
      <Card className="grid gap-2">
        <h2>What each role sees</h2>
        <ul className="grid gap-2">{ROLE_TABLE.map((r) => <li key={r.role}><span className="font-semibold">{r.label}.</span> {r.sees} <span className="text-muted">{r.can}</span></li>)}</ul>
      </Card>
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
  const [slots, items, lists, series] = await Promise.all([choreSlots(barn.barn_id, tz, { edit: powers.edit, money: powers.owner || (powers.team && barn.can_see_money) }), assignedItems({ onlyMine: false, includeUnassigned: true, barn: barn.barn_id, days: 30 }), listChecklists(barn.barn_id), choreSeries(barn.barn_id)]);
  const plans = new Map(series.map((x) => [x.eventId, x]));
  const firstOf = (id: string) => { const x = plans.get(id); return x ? { date: ymdIn(x.startsAt, tz), time: x.allDay ? null : hmIn(x.startsAt, tz) } : undefined; };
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
            {items.rows.map((a) => <AssignedRow key={`${a.eventId}${a.originalAt}`} people={people} me={meId} canAssign={canAdd} canClaim={powers.team} extra={slots[choreKey(a.eventId, a.originalAt)]?.node} asks={slots[choreKey(a.eventId, a.originalAt)]?.asks} mine={meId ? a.assignees.includes(meId) : false}
              a={{ eventId: a.eventId, originalAt: a.originalAt, title: a.title, when: when(a.occursAt, a.allDay, tz), horse: a.animalName, assignees: a.assignees, done: a.status === "done", skipped: a.status === "skipped",
                repeat: a.repeat, byday: plans.get(a.eventId)?.byday ?? [], interval: plans.get(a.eventId)?.interval, first: firstOf(a.eventId), planned: { date: ymdIn(a.originalAt, tz), time: a.allDay ? null : hmIn(a.originalAt, tz) }, time: a.allDay ? null : hmIn(a.occursAt, tz), date: ymdIn(a.occursAt, tz), notes: a.notes, barn: barn.barn_id }} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

async function Mine({ meId, people, tz, today, barn }: { meId: string | null; people: Person[]; tz: string; today: string; barn: string | null }) {
  const [items, open0, hand, names] = await Promise.all([assignedItems({ onlyMine: true, days: 60 }), barn ? clockOpen(barn) : Promise.resolve(null), barn ? listHandoffs(barn) : Promise.resolve([]), nameMap(barn)]);
  const open = items.rows.filter((a) => a.status !== "skipped" && a.status !== "cancelled" && a.kind !== "shift");
  const isToday = (a: (typeof open)[number]) => ymdIn(a.occursAt, tz) <= today && a.status !== "done" || ymdIn(a.occursAt, tz) === today;
  const todays = open.filter(isToday), later = open.filter((a) => !isToday(a));
  const row = (a: (typeof open)[number]) => <AssignedRow key={`${a.eventId}${a.originalAt}`} people={people} me={meId} canAssign={false} mine
    a={{ eventId: a.eventId, originalAt: a.originalAt, title: a.title, when: when(a.occursAt, a.allDay, tz), horse: a.animalName, assignees: a.assignees, done: a.status === "done", repeat: a.repeat }} />;
  return (
    <div className="grid gap-5">
      {barn && <ClockCard barn={barn} since={open0?.since ?? null} sinceLabel={open0 ? timeIn(open0.since, tz) : null} />}
      {items.state === "error" && <ErrorState title="Your list didn't load." body="Reload the page to try again." />}
      {items.state === "missing" ? <NotSwitchedOn what="Assigned chores" />
        : open.length === 0 && items.state !== "error" ? (
          <EmptyState icon="check" title="Nothing is assigned to you" body={<>When someone gives you a chore, it shows up here and on your <Link href="/calendar">calendar</Link>.</>} />
        ) : (
          <>
            <section aria-labelledby="h-today" className="grid gap-3">
              <h2 id="h-today">Today</h2>
              {todays.length === 0 ? <p className="text-muted">Nothing left for you today.</p> : <ul className="grid gap-3">{todays.map(row)}</ul>}
            </section>
            {later.length > 0 && <section aria-labelledby="h-later" className="grid gap-3"><h2 id="h-later">Coming up</h2><ul className="grid gap-3">{later.map(row)}</ul></section>}
          </>
        )}
      {barn && <HandoffBox barn={barn} notes={hand.map((h) => ({ id: h.id, by: h.by === meId ? "You" : names.get(h.by) ?? "A team member", when: `${dayShort(ymdIn(h.at, tz))} at ${timeIn(h.at, tz)}`, text: h.text }))} />}
    </div>
  );
}

async function ShiftsTab({ barn, powers, people, meId, week, today, tz }: { tz: string; barn: string; powers: ReturnType<typeof teamPowers>; people: Person[]; meId: string | null; week: string; today: string }) {
  const shifts = await listShifts(barn, week);
  return (
    <div className="grid gap-6 md:pb-14">
      {shifts.state === "error" && <ErrorState title="The shifts didn't load." body="Reload the page to try again." />}
      <ShiftWeek barn={barn} weekStart={week} shifts={shifts.rows} people={people} canEdit={powers.edit} me={meId} today={today} />
      <ShiftExtras barn={barn} week={week} me={meId} edit={powers.edit} manage={powers.manage} today={today} tz={tz} />
    </div>
  );
}

async function HoursTab({ barn, powers, week, tz, meId, today }: { today: string; barn: string; powers: ReturnType<typeof teamPowers>; week: string; tz: string; meId: string | null }) {
  const [entries, names, open] = await Promise.all([timeEntries(barn, week, addDays(week, 6)), nameMap(barn), clockOpen(barn)]);
  const rows = weekHours(entries.rows, names, week, (iso) => ymdIn(iso, tz));
  const mine = rows.find((r) => r.userId === meId);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const q = (w: string) => `/barn/team?barn=${barn}&tab=hours&week=${w}`;
  return (
    <div className="grid gap-4">
      <ClockCard barn={barn} since={open?.since ?? null} sinceLabel={open ? timeIn(open.since, tz) : null} />
      <div className="flex flex-wrap items-center gap-2">
        <Link href={q(addDays(week, -7))} className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line px-4 font-semibold no-underline">Last week</Link>
        <h2 className="flex-1 text-center text-[18px]">Hours, week of {dayShort(week)}</h2>
        <Link href={q(addDays(week, 7))} className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line px-4 font-semibold no-underline">Next week</Link>
      </div>
      {entries.state === "error" && <ErrorState title="The hours didn't load." body="Reload the page to try again." />}
      {rows.length === 0 ? <EmptyState icon="clock" title="No hours this week" body="Hours show up here when people clock in and out on the Assigned to me tab." /> : (
        <div className="overflow-x-auto rounded-[16px] border border-line bg-card" tabIndex={0} role="region" aria-label="Hours table, scrolls sideways">
          <table className="w-full min-w-[640px] text-left" aria-label="Hours this week">
            <thead><tr className="border-b border-line text-[14.5px] text-muted"><th scope="col" className="p-3">Person</th>{days.map((d) => <th key={d} scope="col" className="p-3">{dayShort(d).split(",")[0]}</th>)}<th scope="col" className="p-3">Total</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.userId} className="border-b border-line last:border-0">
                  <th scope="row" className="p-3 font-semibold">{r.userId === meId ? "You" : r.name}</th>
                  {days.map((d) => <td key={d} className="num p-3">{r.days[d] ? hoursWords(r.days[d]) : ""}</td>)}
                  <td className="num p-3 font-semibold" data-testid={`total-${r.userId}`}>{hoursWords(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <HoursExtras barn={barn} week={week} me={meId} tz={tz} today={today} />
      {mine && <p className="text-muted">Your week: {hoursWords(mine.total)}.</p>}
      {powers.manage && <div><a href={`/barn/team/hours?barn=${barn}&week=${week}`} className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold no-underline" download>Download the hours (CSV)</a></div>}
    </div>
  );
}

async function VisitTab({ barn, today }: { barn: string; today: string }) {
  const [horses, board, places, stays] = await Promise.all([listHorses(), feedBoard(today), listPlaces(barn), listAssignments(barn)]);
  const scope = await visitScope(barn);
  const here = horses.rows.filter((h) => !scope || scope.here(h.id));
  const cur = currentStays(stays.rows, today);
  const placeName = new Map(places.rows.map((p) => [p.id, p.name]));
  if (here.length === 0) return <EmptyState icon="horse" title="No horses to show yet" body="The barn owner chooses which horses you can see." />;
  return (
    <div className="grid gap-3">
      <p className="text-muted">The horses you look after at this barn: where each one is and what it eats.</p>
      <ul className="grid gap-3 md:grid-cols-2" aria-label="Visit sheet">
        {here.map((h) => {
          const feed = board.rows.filter((r) => r.animalId === h.id);
          return (
            <li key={h.id} className="grid gap-1 rounded-[16px] border border-line bg-card p-4" aria-label={callName(h)}>
              <h3 className="text-[18px]">{callName(h)}</h3>
              <p className="text-[15px] text-muted">{placeName.get(cur.get(h.id)?.placeId ?? "") ?? "No stall set"}</p>
              {feed.length === 0 ? <p className="text-[15px]">No feed plan.</p> : <ul className="text-[15px]">{feed.map((f) => <li key={f.planId}><span className="font-semibold">{(f.time[0] ?? "").toUpperCase() + f.time.slice(1)}:</span> {f.items.map(feedLineWords).join(", ") || "nothing"}</li>)}</ul>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const hmIn = (iso: string, tz: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
const when = (iso: string, allDay: boolean, tz: string) => `${dayShort(ymdIn(iso, tz))}${allDay ? "" : ` at ${timeIn(iso, tz)}`}`;
