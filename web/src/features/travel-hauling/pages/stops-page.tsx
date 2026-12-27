import Link from "next/link";
import { StopList } from "@/components/travel/stops";
import { Button, ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { getTrip, listStops, stopStats } from "@/lib/data/travel";
import { STOP_TYPES, isStopType } from "@/lib/travel/stop-types";
import { US_STATES, isState, stateName } from "@/lib/travel/states";
import { PlanBackLink } from "../components/plan-back-link";
import { StopArenas } from "../components/stop-arenas";
import { StopLine } from "../components/stop-line";
import { stopRatings } from "../data/reviews";
import { savedStops } from "../data/stop-extras";

type Params = { state?: string; type?: string; added?: string; saved?: string; trip?: string };

/** Places members stop with horses, by state and kind. `trip` keeps the trip they came from, so a stop goes straight onto it. */
export async function StopsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const state = isState(sp.state) ? sp.state : undefined, type = isStopType(sp.type) ? sp.type : undefined;
  const [me, stops, kept, tz, trip] = await Promise.all([getMe(), listStops({ state, type }), savedStops(), getTz(), sp.trip ? getTrip(sp.trip) : null]);
  const onlySaved = sp.saved === "1";
  const visible = stops.rows.filter((s) => (s.status === "listed" || s.mine) && (!onlySaved || kept.has(s.id)));
  const ids = visible.map((s) => s.id);
  const [stats, ratings] = await Promise.all([stopStats(ids), stopRatings(ids)]);
  const addHref = `/travel/stops/new${state ? `?state=${state}` : ""}`;
  const lines = Object.fromEntries(visible.map((s) => [s.id, <StopLine key={s.id} stop={s} rating={ratings.get(s.id)} kept={kept.has(s.id)} trip={trip?.id} />]));
  return (
    <div className="mx-auto grid max-w-[1040px] gap-5">
      <PlanBackLink href={trip ? `/travel/trips/${trip.id}` : "/travel"} label={trip ? trip.title : "Travel"} />
      <PageHeader title="Places to stop and haul" sub="Overnight stays, pull-over spots, arenas, vets, feed and fuel members have used with horses and trailers. Call ahead to book; prices change."
        action={<ButtonLink href={addHref} variant="primary" icon="plus">Add a stop</ButtonLink>} />
      {sp.added && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Thanks! Your stop is saved. You can see it now; other members see it once it&rsquo;s reviewed.</p>}
      {me?.isAdmin && <p><Link href="/travel/stops/review" className="font-semibold">Review stops members added</Link></p>}
      <form className="flex flex-wrap items-end gap-2" aria-label="Pick a state">
        {trip && <input type="hidden" name="trip" value={trip.id} />}
        <div className="field min-w-[220px] flex-1 sm:flex-none"><label htmlFor="state">State</label>
          <select id="state" name="state" defaultValue={state ?? ""} className="input min-h-12"><option value="">All states</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
        <div className="field min-w-[220px] flex-1 sm:flex-none"><label htmlFor="type">Kind of place</label>
          <select id="type" name="type" defaultValue={type ?? ""} className="input min-h-12"><option value="">All kinds</option>{STOP_TYPES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
        <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="saved" value="1" defaultChecked={onlySaved} className="h-6 w-6 accent-[var(--color-teal)]" />Only my saved stops</label>
        <Button type="submit" size="sm" variant="secondary" icon="search">Show</Button>
      </form>
      {stops.failed ? <p role="alert" className="error-box">The stops didn&rsquo;t load. Check your signal and reload the page.</p>
        : visible.length === 0 ? (
          <EmptyState icon="pin" title={onlySaved ? "No saved stops here" : state ? `No stops in ${stateName(state)} yet` : "No stops yet"}
            body={onlySaved ? "Open a stop and tap Save this stop to keep it." : "Know a good place to stop overnight with horses? Add it so other members can find it."} action={onlySaved ? { label: "See every stop", href: "/travel/stops" } : { label: "Add a stop", href: addHref }} />
        ) : <StopList stops={visible} renderActions={lines} stats={Object.fromEntries(stats)} today={todayIn(tz)} />}
      {state && (!type || type === "arena") && <StopArenas state={state} />}
    </div>
  );
}
