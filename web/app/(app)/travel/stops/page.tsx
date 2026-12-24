import { SureButton } from "@core/ui/confirm-button";
import type { Metadata } from "next";
import Link from "next/link";
import { StopList } from "@/components/travel/stops";
import { Button, ButtonLink, EmptyState, Icon, PageHeader } from "@core/ui";
import { listStops, stopStats } from "@/lib/data/travel";
import { searchBusinesses } from "@/lib/directory";
import { STOP_TYPES, isStopType } from "@/lib/travel/stop-types";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { US_STATES, isState, stateName } from "@/lib/travel/states";
import { removeStopAction } from "../actions";

export const metadata: Metadata = { title: "Overnight stops" };

// Horse-friendly overnight stops by state: listed ones from members, plus the member's own waiting for review.
export default async function StopsPage({ searchParams }: { searchParams: Promise<{ state?: string; type?: string; added?: string }> }) {
  const sp = await searchParams;
  const state = isState(sp.state) ? sp.state : undefined;
  const type = isStopType(sp.type) ? sp.type : undefined;
  const today = todayIn(await getTz());
  const [me, stops] = await Promise.all([getMe(), listStops({ state, type })]);
  const visible = stops.rows.filter((s) => s.status === "listed" || s.mine);
  const statMap = await stopStats(visible.map((s) => s.id));
  // Arenas and showgrounds from the business directory (real listings, never invented): shown when a state is picked.
  let arenas: { slug: string; name: string; city: string | null; website: string | null }[] = [];
  if (state && (!type || type === "arena")) {
    try { arenas = (await searchBusinesses({ state, type: "venue", page: 0 })).rows.slice(0, 8); } catch { arenas = []; }
  }
  const actions = Object.fromEntries(visible.filter((s) => s.mine && s.status === "pending").map((s) => [s.id, (
    <form key={s.id} action={removeStopAction}>
      <input type="hidden" name="stop" value={s.id} />
      <SureButton type="submit" size="sm" variant="ghost" icon="trash">Remove my stop</SureButton>
    </form>
  )]));
  return (
    <div className="mx-auto grid max-w-[1040px] gap-5">
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      <PageHeader title="Places to stop and haul" sub="Overnight stays, pull-over spots, arenas, vets, feed and fuel members have used with horses and trailers. Call ahead to book; prices change."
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
        <div className="field min-w-[220px] flex-1 sm:flex-none">
          <label htmlFor="type">Kind of place</label>
          <select id="type" name="type" defaultValue={type ?? ""} className="input min-h-12">
            <option value="">All kinds</option>{STOP_TYPES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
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
        <StopList stops={visible} renderActions={actions} stats={Object.fromEntries(statMap)} today={today} />
      )}
    {arenas.length > 0 && (
        <section aria-labelledby="ar-h" className="grid gap-2">
          <h2 id="ar-h" className="text-[20px]">Arenas and showgrounds in {stateName(state ?? "")}</h2>
          <p className="text-[15px] text-muted">From the business directory.</p>
          <ul className="grid gap-2 md:grid-cols-2">
            {arenas.map((a) => (
              <li key={a.slug}><Link href={`/businesses/${a.slug}`} className="flex min-h-14 flex-col justify-center rounded-[14px] border border-line bg-card px-4 py-2 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="font-semibold long-text">{a.name}</span><span className="text-[14.5px] text-muted">{a.city ?? ""}</span></Link></li>
            ))}
          </ul>
          <p><Link href={`/businesses?type=venue&state=${state}`} className="inline-flex min-h-11 items-center font-semibold">See all arenas in {stateName(state ?? "")}</Link></p>
        </section>
      )}
    </div>
  );
}
