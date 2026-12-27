import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { ButtonLink, EmptyState, Icon, PageHeader, type IconName } from "@core/ui";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listTrips } from "@/lib/data/travel";
import { SharedTripCard, TripCard } from "../components/trip-card";
import { myHaulRequests } from "../data/haul-requests";
import { rigChecks, rigs } from "../data/rigs";
import { tripsSharedWithMe } from "../data/trip-plan";
import { current, dueState } from "../domain/upkeep";

const PAST_SHOWN = 30;
const TOOLS: { href: string; icon: IconName; title: string; body: string }[] = [
  { href: "/travel/haul", icon: "share", title: "Hauling board", body: "Room in your trailer, or need a ride? Post it, agree a price, and review each other." },
  { href: "/travel/stops", icon: "pin", title: "Places to stop and haul", body: "Overnight stays, pull-over spots, arenas, vets and fuel members use, by state." },
  { href: "/travel/rigs", icon: "ruler", title: "Trailers and trucks", body: "Weights, tires, brakes and what's coming due." },
  { href: "/travel/entry-rules", icon: "file", title: "State rules for horses", body: "Coggins, health certificate and permits, state by state." },
  { href: "/travel/packing", icon: "check", title: "Packing lists", body: "Make your own lists and use them on any trip." },
  { href: "/weather", icon: "sun", title: "Weather", body: "Your barn and the places you haul to." },
  { href: "/connect", icon: "link", title: "Cameras and imports", body: "Barn cameras, rides from your watch, and your calendar link." },
];

/** What is waiting on this member: a haul to answer, or a late part on a rig. */
async function waiting(today: string): Promise<{ href: string; words: string }[]> {
  const [requests, gear, live] = await Promise.all([myHaulRequests(), rigs(), liveNumbers(["rig_due_soon_days"])]);
  const checks = await rigChecks(gear.rows.map((g) => g.id));
  const answers = requests.rows.filter((r) => (r.status === "asked" && r.i_haul) || (r.status === "quoted" && !r.i_haul)).length;
  const rigsDue = gear.rows.filter((g) => current(checks.rows.filter((c) => c.equipment_id === g.id)).some((c) => dueState(c.due_on, today, live.rig_due_soon_days) === "late"));
  return [
    ...(answers ? [{ href: "/travel/haul/requests", words: answers === 1 ? "1 haul request needs your answer" : `${answers} haul requests need your answer` }] : []),
    ...rigsDue.map((g) => ({ href: `/travel/rigs/${g.id}`, words: `${g.name}: upkeep is late` })),
  ];
}

export async function TravelHomePage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [trips, horses, shared, todo] = await Promise.all([listTrips(), listHorses(), tripsSharedWithMe(), waiting(today)]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const upcoming = trips.rows.filter((t) => (t.returnOn ?? t.leaveOn) >= today);
  const past = trips.rows.filter((t) => (t.returnOn ?? t.leaveOn) < today).reverse();
  return (
    <div className="mx-auto grid max-w-[1040px] gap-6">
      <TzCookie current={tz} />
      <PageHeader title="Travel and hauling" sub="Plan trips, check papers, pack, find a haul or a stop, and get help on the road."
        action={<ButtonLink href="/travel/trips/new" variant="primary" icon="plus">Plan a trip</ButtonLink>} />
      <Link href="/travel/roadside" className="flex min-h-16 items-center gap-3 rounded-[16px] border-[1.5px] border-error bg-error-soft px-4 py-3 text-ink no-underline hover:text-ink">
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-error text-white"><Icon name="alert" size={22} /></span>
        <span className="grid"><span className="font-bold">Roadside help</span><span className="text-[15px]">Breakdown, flat tire, horse down, fire or accident: what to do, step by step.</span></span>
        <Icon name="chevronRight" className="ml-auto text-muted" />
      </Link>
      {todo.length > 0 && (
        <ul aria-label="Waiting on you" className="grid gap-2">
          {todo.map((t) => <li key={t.words}><Link href={t.href} className="flex min-h-12 items-center gap-2 rounded-[14px] border border-gold-line bg-gold-soft px-4 py-2 font-semibold text-ink no-underline hover:text-ink"><Icon name="bell" size={18} />{t.words}</Link></li>)}
        </ul>
      )}
      <section aria-labelledby="trips-h" className="grid gap-3">
        <h2 id="trips-h" className="text-[20px]">Your trips</h2>
        {trips.failed && trips.rows.length === 0 ? <p role="alert" className="error-box">Your trips didn&rsquo;t load. Check your signal and reload the page.</p>
          : upcoming.length === 0 ? <EmptyState icon="calendar" title="No trips coming up" body="Plan a trip to get a packing list, a papers check for every horse, and a reminder on your calendar." action={{ label: "Plan a trip", href: "/travel/trips/new" }} />
            : <ul className="grid gap-3 md:grid-cols-2">{upcoming.map((t) => <li key={t.id}><TripCard trip={t} names={names} today={today} /></li>)}</ul>}
        {past.length > 0 && (
          <details className="rounded-[16px] border border-line bg-card p-4">
            <summary className="min-h-11 cursor-pointer font-semibold">Past trips ({past.length})</summary>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">{past.slice(0, PAST_SHOWN).map((t) => <li key={t.id}><TripCard trip={t} names={names} today={today} /></li>)}</ul>
          </details>
        )}
      </section>
      {(shared.rows.length > 0 || shared.failed) && (
        <section aria-labelledby="shared-h" className="grid gap-3">
          <h2 id="shared-h" className="text-[20px]">Shared with you</h2>
          {shared.failed ? <p role="alert" className="error-box">Trips shared with you didn&rsquo;t load. Reload the page.</p>
            : <ul className="grid gap-3 md:grid-cols-2">{shared.rows.map((t) => <li key={t.trip_id}><SharedTripCard trip={t} /></li>)}</ul>}
        </section>
      )}
      <section aria-labelledby="tools-h" className="grid gap-3">
        <h2 id="tools-h" className="text-[20px]">More for the road</h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {TOOLS.map((t) => (
            <li key={t.href}><Link href={t.href} className="flex h-full gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={t.icon} size={22} /></span>
              <span className="grid content-start gap-0.5"><span className="font-bold">{t.title}</span><span className="text-[15px] text-muted">{t.body}</span></span>
            </Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
