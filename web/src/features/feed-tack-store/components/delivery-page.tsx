import "server-only";
import { TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { isYmd } from "@/lib/care-dates";
import { signPaths } from "@/lib/data/market";
import { addDay, dayWords } from "@core/forms/days";
import { facts } from "@core/forms/show";
import { LandMap } from "@core/map/land-map";
import type { Corner } from "@core/map/shape";
import { readLiveFlag } from "@core/policy/live-flag";
import { Button, ButtonLink, EmptyState } from "@core/ui";
import { startDay } from "../actions/start-day";
import { stopsOn, toDeliver, zones } from "../data/store";
import { CARD, NotLoaded, Part } from "./counter-frame";
import { CounterGate, type Ready } from "./counter-gate";
import { StopCard } from "./stop-card";
import { AddStop } from "./stop-forms";

async function Day({ r, day }: { r: Ready; day: string }) {
  if (!(await readLiveFlag("store_deliveries"))) return <EmptyState icon="clock" title="Deliveries are off right now" body="Your areas and delivery days are still saved. They show again as soon as it's switched on." />;
  const [stops, waiting, areas] = await Promise.all([stopsOn(r.shop.id, day), toDeliver(r.shop.id), zones(r.shop.id)]);
  if (stops.failed || waiting.failed) return <NotLoaded what="This delivery day" />;
  const proofs = await signPaths(stops.rows.map((s) => s.proof_path ?? ""));
  const pins = stops.rows.flatMap((s, i) => s.lat !== null && s.lng !== null ? [{ id: s.id, label: `${i + 1}. ${s.buyer ?? ""}`, lat: s.lat, lng: s.lng, tone: s.done_at ? "teal" as const : "gold" as const }] : []);
  const near = pins.map((p): Corner => [p.lng, p.lat]), toLoad = stops.rows.filter((s) => !s.done_at && !s.missed && s.status !== "sent").length, open = stops.rows.filter((s) => !s.done_at && !s.missed);
  const mine = waiting.rows.filter((w) => w.deliver_on === day), other = waiting.rows.filter((w) => w.deliver_on !== day), old = day < r.today;
  return (
    <>
      <form className="flex flex-wrap items-end gap-2"><label className="grid gap-1"><span className="font-semibold">Delivery day</span><TextInput type="date" name="day" required defaultValue={day} /></label><Button type="submit">Show</Button>
        <ButtonLink variant="ghost" href={`/counter/delivery?day=${addDay(day, -1)}`}>Day before</ButtonLink><ButtonLink variant="ghost" href={`/counter/delivery?day=${addDay(day, 1)}`}>Day after</ButtonLink></form>
      <Part id="stops" title={dayWords(day)} sub={stops.rows.length ? `${stops.rows.length} ${stops.rows.length === 1 ? "stop" : "stops"}` : undefined}>
        {!stops.rows.length ? <EmptyState icon="pin" title="No stops on this day" body={areas.rows.length ? "Put orders on it from the list below." : "Add a delivery area first, so buyers can ask for it."} action={areas.rows.length ? undefined : { label: "Add an area", href: "/counter/setup#areas" }} /> : (
          <>
            {pins.length > 0 && <LandMap shapes={[]} pins={pins} label="Map of today's stops. The same stops are in the list below." />}
            {toLoad > 0 && <ActionForm key={toLoad} action={startDay} submit="It's all on the truck" hidden={{ shop: r.shop.id, day }}><p className="text-[15px]">Tells every buyer on this day that their order is on its way.</p></ActionForm>}
            <ol aria-label="Stops" className="grid gap-3">{stops.rows.map((s, i) => <StopCard key={`${s.id}-${s.missed ?? ""}`} s={s} nth={i + 1} first={open[0]?.id === s.id} last={open.at(-1)?.id === s.id} userId={r.userId} proof={proofs.get(s.proof_path ?? "") ?? null} />)}</ol>
          </>
        )}
      </Part>
      {([["for-day", "Asked for this day", mine], ["other", "Waiting for a day", other]] as const).map(([id, title, rows]) => rows.length > 0 && (
        <Part key={id} id={id} title={title}>
          <ul aria-label={title} className="grid gap-3">{rows.map((w) => (
            <li key={w.order_id} className={CARD}><h3 className="text-[17px] long-text">{w.buyer}</h3><p className="whitespace-pre-line long-text" data-no-translate>{w.ship_to}</p><p className="long-text">{w.items}</p><p className="text-[15px] text-muted">{facts(`Order ${w.number}`, w.zone, w.deliver_on && `asked for ${dayWords(w.deliver_on)}`)}</p>
              {!old && <AddStop shop={r.shop.id} order={w.order_id} day={day} near={near} />}</li>
          ))}</ul>
        </Part>
      ))}
    </>
  );
}
export async function DeliveryPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  return <CounterGate tab="delivery" title="Delivery">{(r) => <Day r={r} day={isYmd(day) ? day : r.today} />}</CounterGate>;
}
