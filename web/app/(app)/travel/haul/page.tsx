import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { HaulContact, HaulPostForm } from "@/components/travel/haul-forms";
import { Badge, Button, Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { longDate, todayIn } from "@/lib/care-dates";
import { listHaulPosts, type HaulPost } from "@/lib/data/travel";
import { US_STATES, isState, stateName } from "@/lib/travel/states";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { HaulerBadge, HaulerCard, haulerRecords, recheckOldHaulers } from "@features/travel-hauling/server";
import { closeHaulAction } from "../actions";

export const metadata: Metadata = { title: "Hauling board" };

const place = (city: string | null, state: string) => (city ? `${city}, ${state}` : stateName(state));

type Haulers = Awaited<ReturnType<typeof haulerRecords>>;

function PostCard({ p, haulers }: { p: HaulPost; haulers: Haulers }) {
  const route = `${place(p.fromCity, p.fromState)} to ${place(p.toCity, p.toState)}`;
  return (
    <Card className="grid gap-2" aria-label={`${p.kind === "have_room" ? "Has room" : "Needs a ride"}: ${route}`}>
      <div className="flex flex-wrap items-center gap-2">
        {p.kind === "have_room" ? <Badge tone="teal">Has room</Badge> : <Badge tone="warn">Needs a ride</Badge>}
        {p.status === "closed" && <Badge>Closed</Badge>}
        {p.mine && <Badge tone="ok">Your post</Badge>}
      </div>
      <p className="text-[18px] font-bold long-text">{route}</p>
      <p className="text-muted">Leaving {longDate(p.leaveOn)}{p.spaces ? ` · ${p.spaces} ${p.kind === "have_room" ? (p.spaces === 1 ? "space" : "spaces") : (p.spaces === 1 ? "horse" : "horses")}` : ""} · Posted by {p.mine ? "you" : p.authorName}</p>
      {p.kind === "have_room" && <HaulerBadge record={haulers.get(p.authorId)} />}
      {p.notes && <p className="long-text whitespace-pre-line">{p.notes}</p>}
      {p.mine ? (
        p.status === "open" && (
          <form action={closeHaulAction}>
            <input type="hidden" name="post" value={p.id} />
            <Button type="submit" size="sm" variant="secondary" icon="check">Close this post</Button>
          </form>
        )
      ) : (
        <HaulContact postId={p.id} name={p.authorName} route={route} date={longDate(p.leaveOn)} kind={p.kind} />
      )}
    </Card>
  );
}

// The hauling load board: open posts by route and date, posting, and contacting the poster.
export default async function HaulPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; date?: string; kind?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const from = isState(sp.from) ? sp.from : undefined;
  const to = isState(sp.to) ? sp.to : undefined;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date > today ? sp.date : today;
  const kind = sp.kind === "have_room" || sp.kind === "need_ride" ? sp.kind : undefined;
  const [open, mine] = await Promise.all([listHaulPosts({ from, to, onOrAfter: date, kind }), listHaulPosts({ mine: true, onOrAfter: today })]);
  const others = open.rows.filter((p) => !p.mine);
  const me = await getMe();
  const haulers = await haulerRecords([...open.rows.map((p) => p.authorId), ...(me ? [me.userId] : [])]);
  recheckOldHaulers([...haulers.values()]);
  const filtered = Boolean(from || to || kind || date !== today);
  const STATES = US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>);
  return (
    <div className="mx-auto grid max-w-[1040px] gap-6">
      <TzCookie current={tz} />
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      <PageHeader title="Hauling board" sub="Members with room in their trailer, and members who need a ride. Message each other here; no phone numbers needed." />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="open-h" className="grid gap-3">
          <h2 id="open-h" className="text-[20px]">Open posts</h2>
          <form role="search" aria-label="Filter posts" className="grid grid-cols-2 gap-2 rounded-[16px] border border-line bg-side p-3 sm:grid-cols-4">
            <div className="field min-w-0"><label htmlFor="f-from">From</label><select id="f-from" name="from" defaultValue={from ?? ""} className="input min-h-12"><option value="">Any state</option>{STATES}</select></div>
            <div className="field min-w-0"><label htmlFor="f-to">To</label><select id="f-to" name="to" defaultValue={to ?? ""} className="input min-h-12"><option value="">Any state</option>{STATES}</select></div>
            <div className="field min-w-0"><label htmlFor="f-date">On or after</label><input id="f-date" name="date" type="date" defaultValue={date} min={today} className="input min-h-12 w-full min-w-0" /></div>
            <div className="field min-w-0"><label htmlFor="f-kind">Showing</label>
              <select id="f-kind" name="kind" defaultValue={kind ?? ""} className="input min-h-12"><option value="">Everything</option><option value="have_room">Has room</option><option value="need_ride">Needs a ride</option></select></div>
            <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-4">
              <Button type="submit" size="sm" variant="primary" icon="filter">Show posts</Button>
              {filtered && <Link href="/travel/haul" className="inline-flex min-h-12 items-center px-2 font-semibold">Clear</Link>}
            </div>
          </form>
          {open.failed ? (
            <p role="alert" className="error-box">The board didn&rsquo;t load. Check your signal and reload the page.</p>
          ) : others.length === 0 ? (
            <EmptyState icon="share" title={filtered ? "No posts match" : "No open posts yet"}
              body={filtered ? "Try another state or date, or post what you need so others can find you." : "Be the first: post the room you have, or the ride you need."} />
          ) : (
            <ul className="grid gap-3">{others.map((p) => <li key={p.id}><PostCard p={p} haulers={haulers} /></li>)}</ul>
          )}
        </section>

        <aside className="grid gap-6">
          <section aria-labelledby="post-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            <h2 id="post-h" className="text-[20px]">Post a haul</h2>
            <HaulPostForm today={today} />
            <p className="text-[14.5px] text-muted">There&rsquo;s a limit on posts in a day. Meet in a public place, check the hauler&rsquo;s insurance and papers, and agree the price in writing.</p>
          </section>
          <HaulerCard record={me ? haulers.get(me.userId) : undefined} />
          <section aria-labelledby="mine-h" className="grid gap-3">
            <h2 id="mine-h" className="text-[20px]">Your posts</h2>
            {mine.rows.length === 0 ? <p className="text-muted">You haven&rsquo;t posted yet.</p> : (
              <ul className="grid gap-3">{mine.rows.slice(0, 20).map((p) => <li key={p.id}><PostCard p={p} haulers={haulers} /></li>)}</ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
