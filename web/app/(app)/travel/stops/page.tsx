import type { Metadata } from "next";
import Link from "next/link";
import { StopList } from "@/components/travel/stops";
import { Button, ButtonLink, EmptyState, Icon, PageHeader } from "@/components/ui";
import { listStops } from "@/lib/data/travel";
import { getMe } from "@/lib/supabase/server";
import { US_STATES, isState, stateName } from "@/lib/travel/states";
import { removeStopAction } from "../actions";

export const metadata: Metadata = { title: "Overnight stops" };

// Horse-friendly overnight stops by state: listed ones from members, plus the member's own waiting for review.
export default async function StopsPage({ searchParams }: { searchParams: Promise<{ state?: string; added?: string }> }) {
  const sp = await searchParams;
  const state = isState(sp.state) ? sp.state : undefined;
  const [me, stops] = await Promise.all([getMe(), listStops({ state })]);
  const visible = stops.rows.filter((s) => s.status === "listed" || s.mine);
  const actions = Object.fromEntries(visible.filter((s) => s.mine && s.status === "pending").map((s) => [s.id, (
    <form key={s.id} action={removeStopAction}>
      <input type="hidden" name="stop" value={s.id} />
      <Button type="submit" size="sm" variant="ghost" icon="trash">Remove my stop</Button>
    </form>
  )]));
  return (
    <div className="mx-auto grid max-w-[1040px] gap-5">
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      <PageHeader title="Overnight stops" sub="Places members have stayed with horses: stalls, paddocks, rig parking. Call ahead to book; prices change."
        action={<ButtonLink href={`/travel/stops/new${state ? `?state=${state}` : ""}`} variant="primary" icon="plus">Add a stop</ButtonLink>} />
      {sp.added && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Thanks! Your stop is saved. You can see it now; other members see it once it&rsquo;s reviewed.</p>}
      {me?.isAdmin && <p><Link href="/travel/stops/review" className="font-semibold">Review stops members added</Link></p>}
      <form className="flex flex-wrap items-end gap-2" aria-label="Pick a state">
        <div className="field min-w-[220px] flex-1 sm:flex-none">
          <label htmlFor="state">State</label>
          <select id="state" name="state" defaultValue={state ?? ""} className="input min-h-12">
            <option value="">All states</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </div>
        <Button type="submit" size="sm" variant="secondary" icon="search">Show</Button>
      </form>
      {stops.failed ? (
        <p role="alert" className="error-box">The stops didn&rsquo;t load. Check your signal and reload the page.</p>
      ) : visible.length === 0 ? (
        <EmptyState icon="pin" title={state ? `No stops in ${stateName(state)} yet` : "No stops yet"}
          body="Know a good place to stop overnight with horses? Add it so other members can find it."
          action={{ label: "Add a stop", href: `/travel/stops/new${state ? `?state=${state}` : ""}` }} />
      ) : (
        <StopList stops={visible} renderActions={actions} />
      )}
    </div>
  );
}
