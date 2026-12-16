import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { Badge, ButtonLink, EmptyState, Icon, PageHeader, type IconName } from "@/components/ui";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listTrips, type Trip } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Travel and hauling" };

const TOOLS: { href: string; icon: IconName; title: string; body: string }[] = [
  { href: "/travel/haul", icon: "share", title: "Hauling board", body: "Room in your trailer, or need a ride? Post it and message other members." },
  { href: "/travel/stops", icon: "pin", title: "Places to stop and haul", body: "Overnight stays, pull-over spots, arenas, vets and fuel members use, by state. Add yours and mark where you stayed." },
  { href: "/connect", icon: "link", title: "Cameras and imports", body: "Barn cameras, rides from your watch, and your calendar link." },
];

function TripCard({ t, names, today }: { t: Trip; names: Map<string, string>; today: string }) {
  const done = t.checklist.filter((i) => i.done).length;
  const horses = t.animalIds.map((id) => names.get(id)).filter(Boolean).join(", ");
  const states = t.toStates.map(stateName).join(", ");
  return (
    <Link href={`/travel/trips/${t.id}`} className="grid h-full gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-bold long-text">{t.title}</span>
        {t.leaveOn === today ? <Badge tone="gold">Leaving today</Badge> : null}
      </span>
      <span className="text-[15px] text-muted">{longDate(t.leaveOn)}{t.returnOn ? ` to ${longDate(t.returnOn)}` : ""}{states ? ` · ${states}` : ""}</span>
      {horses && <span className="text-[15px] text-muted long-text">{horses}</span>}
      <span className="text-[15px]"><span className="num font-semibold">{done}</span> of {t.checklist.length} packed</span>
    </Link>
  );
}

// Travel hub: trips coming up, the big roadside help button, and the other travel tools.
export default async function TravelPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [trips, horses] = await Promise.all([listTrips(), listHorses()]);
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
        <span className="grid">
          <span className="font-bold">Roadside help</span>
          <span className="text-[15px]">Breakdown, flat tire, horse down, fire or accident: what to do, step by step.</span>
        </span>
        <Icon name="chevronRight" className="ml-auto text-muted" />
      </Link>

      <section aria-labelledby="trips-h" className="grid gap-3">
        <h2 id="trips-h" className="text-[20px]">Your trips</h2>
        {trips.failed && trips.rows.length === 0 ? (
          <p role="alert" className="error-box">Your trips didn&rsquo;t load. Check your signal and reload the page.</p>
        ) : upcoming.length === 0 ? (
          <EmptyState icon="calendar" title="No trips coming up" body="Plan a trip to get a packing list, a papers check for every horse, and a reminder on your calendar."
            action={{ label: "Plan a trip", href: "/travel/trips/new" }} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">{upcoming.map((t) => <li key={t.id}><TripCard t={t} names={names} today={today} /></li>)}</ul>
        )}
        {past.length > 0 && (
          <details className="rounded-[16px] border border-line bg-card p-4">
            <summary className="min-h-11 cursor-pointer font-semibold">Past trips ({past.length})</summary>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">{past.slice(0, 30).map((t) => <li key={t.id}><TripCard t={t} names={names} today={today} /></li>)}</ul>
          </details>
        )}
      </section>

      <section aria-labelledby="tools-h" className="grid gap-3">
        <h2 id="tools-h" className="text-[20px]">More for the road</h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {TOOLS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="flex h-full gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={t.icon} size={22} /></span>
                <span className="grid gap-0.5"><span className="font-bold">{t.title}</span><span className="text-[15px] text-muted">{t.body}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
