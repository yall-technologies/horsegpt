import Link from "next/link";
import type { Metadata } from "next";
import { findGroups, myGroups, recentRides, rideStats } from "@/lib/data/groups";
import { meetStatus } from "@/lib/data/meet";
import { appSwitch } from "@core/switches/app-switch";
import { GROUP_KINDS, isGroupKind, isState, milesFromMeters, minutesText, monthName } from "@/lib/groups-core";
import { Badge, Button, ButtonLink, Card, EmptyState, PageHeader, Tabs } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { myMutes } from "@features/trust-safety/server";
import { GroupRow } from "@/components/groups/cards";
import { RideShareForm } from "@/components/groups/forms";

export const metadata: Metadata = { title: "Groups" };

const NOT_ON = { title: "Groups aren't switched on yet", body: "Clubs, teams and riding groups will show here. Nothing was lost." };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string; state?: string; kind?: string }> }) {
  const sp = await searchParams;
  const [mine, meetOpen] = await Promise.all([meetStatus(), appSwitch("app_meet")]);
  const meet = meetOpen ? mine.rows[0]?.status : undefined; // "not_allowed" for under 18 or no age on file: no link at all
  const show = sp.show === "find" ? "find" : "mine";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const state = isState((sp.state ?? "").toUpperCase()) ? (sp.state ?? "").toUpperCase() : null;
  const kind = isGroupKind(sp.kind) ? sp.kind : null;
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Groups" sub="Clubs, teams, riding groups and horse owner groups, each with posts and a group chat."
        action={<ButtonLink href="/groups/new" variant="primary" icon="plus" className="max-md:hidden">Start a group</ButtonLink>} />
      <ButtonLink href="/groups/new" variant="primary" icon="plus" className="mb-2 w-full md:hidden">Start a group</ButtonLink>
      <Tabs label="Which groups" current={show} items={[
        { key: "mine", label: "My groups", href: "/groups" },
        { key: "find", label: "Find groups", href: "/groups?show=find" },
      ]} />
      {show === "mine" ? <Mine /> : <Find q={q} state={state} kind={kind} />}
      {meet === "on" || meet === "off" ? (
        <p className="mt-6 text-sm text-muted">Looking to meet other horse people (18 and over)? <Link href="/meet" className="underline">Open Meet</Link></p>
      ) : null}
    </div>
  );
}

async function Mine() {
  const [mine, stats, rides, isMuted] = await Promise.all([myGroups(), rideStats(), recentRides(), myMutes()]);
  const invited = mine.rows.filter((g) => g.my_status === "invited");
  const rest = mine.rows.filter((g) => g.my_status !== "invited");
  const s = stats.rows[0];
  return (
    <div className="grid gap-6">
      {mine.state === "missing" ? <EmptyState icon="profiles" title={NOT_ON.title} body={NOT_ON.body} />
        : mine.state === "error" ? <LoadFailed what="your groups" href="/groups" />
        : mine.rows.length === 0 ? (
          <EmptyState icon="profiles" title="You're not in any groups yet"
            body="Find your club, team or riding group, or start one for your barn friends or your horse's owners."
            action={{ label: "Find groups", href: "/groups?show=find" }}>
            <Link href="/groups/new" className="inline-flex min-h-12 items-center font-semibold">Start a group</Link>
          </EmptyState>
        ) : (
          <>
            {invited.length > 0 && (
              <section aria-labelledby="inv-h" className="grid gap-2">
                <h2 id="inv-h" className="text-[18px]">Invites for you</h2>
                <ul className="grid gap-2">{invited.map((g) => (
                  <li key={g.id}><GroupRow slug={g.slug} name={g.name} kind={g.kind} members={g.member_count} badge={<Badge tone="gold">Invited</Badge>} /></li>
                ))}</ul>
              </section>
            )}
            <section aria-labelledby="mine-h" className="grid gap-2">
              <h2 id="mine-h" className="sr-only">Your groups</h2>
              <ul className="grid gap-2">{rest.map((g) => (
                <li key={g.id}>
                  <GroupRow slug={g.slug} name={g.name} kind={g.kind} members={g.member_count}
                    note={g.my_status === "requested" ? "Waiting for a yes" : g.my_role === "owner" ? "You run it" : null}
                    badge={isMuted("group", g.id) ? <Badge>Muted</Badge> : g.unread > 0 ? <Badge tone="teal">{g.unread} new</Badge> : undefined} />
                </li>
              ))}</ul>
            </section>
          </>
        )}

      <section aria-labelledby="ride-h">
        <Card tone="cream" className="grid gap-3">
          <h2 id="ride-h" className="text-[18px]">Your riding in {monthName(s?.month)}</h2>
          {stats.state !== "ok" || !s ? (
            <p className="text-muted">Your ride stats show here once ride logs are switched on.</p>
          ) : s.rides === 0 ? (
            <p className="text-muted">No rides logged this month yet. Log a ride from a horse&rsquo;s page, then share it here.</p>
          ) : (
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[12px] border border-line bg-card p-3"><dt className="text-[14px] text-muted">Rides</dt><dd className="text-[22px] font-bold">{s.rides}</dd></div>
              <div className="rounded-[12px] border border-line bg-card p-3"><dt className="text-[14px] text-muted">Time</dt><dd className="text-[22px] font-bold">{minutesText(s.minutes)}</dd></div>
              <div className="rounded-[12px] border border-line bg-card p-3"><dt className="text-[14px] text-muted">Distance</dt><dd className="text-[22px] font-bold">{milesFromMeters(s.distance_m) ?? 0} mi</dd></div>
            </dl>
          )}
          {rides.rows.length > 0 && (
            <details>
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">Share a ride to your feed</summary>
              <div className="mt-2"><RideShareForm rides={rides.rows} /></div>
            </details>
          )}
        </Card>
      </section>
    </div>
  );
}

async function Find({ q, state, kind }: { q: string; state: string | null; kind: string | null }) {
  const found = await findGroups(q, state, kind);
  return (
    <div className="grid gap-4">
      <form role="search" action="/groups" className="grid gap-3 rounded-[16px] border border-line bg-card p-3 md:grid-cols-[1fr_110px_180px_auto] md:items-end md:p-4">
        <input type="hidden" name="show" value="find" />
        <div className="field">
          <label htmlFor="g-q">Name or about</label>
          <input id="g-q" name="q" defaultValue={q} maxLength={80} className="input" placeholder="Barrel club, 4-H, trail…" />
        </div>
        <div className="field">
          <label htmlFor="g-state">State</label>
          <input id="g-state" name="state" defaultValue={state ?? ""} maxLength={2} className="input uppercase" placeholder="UT" />
        </div>
        <div className="field">
          <label htmlFor="g-kind">Kind</label>
          <select id="g-kind" name="kind" defaultValue={kind ?? ""} className="input">
            <option value="">Any kind</option>
            {GROUP_KINDS.filter((k) => k.value !== "ownership").map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </div>
        <Button type="submit" variant="primary" icon="search">Search</Button>
      </form>
      {found.state === "missing" ? <EmptyState icon="profiles" title={NOT_ON.title} body={NOT_ON.body} />
        : found.state === "error" ? <LoadFailed what="groups" href="/groups?show=find" />
        : found.rows.length === 0 ? (
          <EmptyState icon="search" title={q || state || kind ? "No groups match" : "No groups yet"}
            body={q || state || kind ? "Try fewer words or another state. Or start the group yourself." : "Be the first: start a club, team or riding group."}
            action={{ label: "Start a group", href: "/groups/new" }} />
        ) : (
          <ul className="grid gap-2" aria-label="Groups found">
            {found.rows.map((g) => (
              <li key={g.id}>
                <GroupRow slug={g.slug} name={g.name} kind={g.kind} members={g.member_count}
                  note={[g.city, g.state].filter(Boolean).join(", ") || null}
                  badge={g.my_status === "active" ? <Badge tone="ok">Joined</Badge> : g.my_status === "requested" ? <Badge>Asked</Badge> : undefined} />
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
