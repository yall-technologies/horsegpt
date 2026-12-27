import { TzCookie } from "@/components/care/tz-cookie";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listHaulPosts, type HaulPost } from "@/lib/data/travel";
import { isState } from "@/lib/travel/states";
import { HaulFilter } from "../components/haul-filter";
import { HaulPostCard, type BoardFacts } from "../components/haul-post-card";
import { HaulPostForm } from "../components/haul-post-form";
import { HaulerCard } from "../components/hauler-card";
import { PlanBackLink } from "../components/plan-back-link";
import { haulExtras, myHaulRequests, spacesLeft } from "../data/haul-requests";
import { haulRecords } from "../data/reviews";
import { isDay } from "../domain/form";
import { haulerRecords } from "../server/hauler-records";
import { recheckOldHaulers } from "../services/recheck-old-haulers";

type Params = { from?: string; to?: string; date?: string; kind?: string };
const MINE_SHOWN = 20;

async function boardFacts(posts: HaulPost[], me: string | undefined, today: string): Promise<BoardFacts> {
  const ids = [...new Set(posts.map((p) => p.id))], people = [...new Set(posts.map((p) => p.authorId))];
  const [extras, left, records, checked, horses, canAsk] = await Promise.all([
    haulExtras(ids), spacesLeft(ids), haulRecords(people), haulerRecords([...people, ...(me ? [me] : [])]), listHorses(), readLiveFlag("haul_requests"),
  ]);
  recheckOldHaulers([...checked.values()]);
  return { today, extras, left, records, checked, canAsk, horses: horses.rows.map((h) => ({ id: h.id, name: callName(h) })) };
}

export async function HaulBoardPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const from = isState(sp.from) ? sp.from : undefined, to = isState(sp.to) ? sp.to : undefined;
  const date = sp.date && isDay(sp.date) && sp.date > today ? sp.date : today;
  const kind = sp.kind === "have_room" || sp.kind === "need_ride" ? sp.kind : undefined;
  const [open, mine, me, requests] = await Promise.all([listHaulPosts({ from, to, onOrAfter: date, kind }), listHaulPosts({ mine: true, onOrAfter: today }), getMe(), myHaulRequests()]);
  const facts = await boardFacts([...open.rows, ...mine.rows], me?.userId, today);
  const others = open.rows.filter((p) => !p.mine);
  const filtered = Boolean(from || to || kind || date !== today);
  const waiting = requests.rows.filter((r) => (r.status === "asked" && r.i_haul) || (r.status === "quoted" && !r.i_haul)).length;
  return (
    <div className="mx-auto grid max-w-[1040px] gap-6">
      <TzCookie current={tz} />
      <PlanBackLink href="/travel" label="Travel" />
      <PageHeader title="Hauling board" sub="Members with room in their trailer, and members who need a ride. No phone numbers needed."
        action={<ButtonLink href="/travel/haul/requests" icon="bell">Your requests{waiting ? ` (${waiting} to answer)` : ""}</ButtonLink>} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="open-h" className="grid gap-3">
          <h2 id="open-h" className="text-[20px]">Open posts</h2>
          <HaulFilter from={from} to={to} date={date} kind={kind} today={today} filtered={filtered} />
          {open.failed ? <p role="alert" className="error-box">The board didn&rsquo;t load. Check your signal and reload the page.</p>
            : others.length === 0 ? <EmptyState icon="share" title={filtered ? "No posts match" : "No open posts yet"} body={filtered ? "Try another state or date, or post what you need so others can find you." : "Be the first: post the room you have, or the ride you need."} />
              : <ul className="grid gap-3">{others.map((p) => <li key={p.id}><HaulPostCard p={p} facts={facts} /></li>)}</ul>}
        </section>
        <aside className="grid gap-6">
          <section aria-labelledby="post-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            <h2 id="post-h" className="text-[20px]">Post a haul</h2>
            <HaulPostForm today={today} />
            <p className="text-[14.5px] text-muted">There&rsquo;s a limit on posts in a day. HorseGPT doesn&rsquo;t take or hold the money: you pay each other. Check the hauler&rsquo;s insurance and papers before you load.</p>
          </section>
          <HaulerCard record={me ? facts.checked.get(me.userId) : undefined} />
          <section aria-labelledby="mine-h" className="grid gap-3">
            <h2 id="mine-h" className="text-[20px]">Your posts</h2>
            {mine.failed ? <p role="alert" className="error-box">Your posts didn&rsquo;t load. Reload the page.</p> : mine.rows.length === 0 ? <p className="text-muted">You haven&rsquo;t posted yet.</p>
              : <ul className="grid gap-3">{mine.rows.slice(0, MINE_SHOWN).map((p) => <li key={p.id}><HaulPostCard p={p} facts={facts} /></li>)}</ul>}
          </section>
        </aside>
      </div>
    </div>
  );
}
