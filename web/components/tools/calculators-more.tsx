"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { DEFAULT_TONNES_PER_M3, DEFAULT_TONS_PER_YD3, GESTATION, foalingDates, footingMetric, footingUS, trailerCheck, type Hitch } from "@/lib/tools/calc";
import { formatWeight, kgToLb, num, weightUnit, type Units } from "@/lib/units-system";

// The barn calculators. Each one: clear inputs, an explained answer that updates as you type, and where the
import { Answer, Big, Grid, Num, Source, n } from "./calc-parts";

// ---- trailer -----------------------------------------------------------------------------------------
export function TrailerCalc({ units }: { units: Units }) {
  const id = useId();
  const [horses, setHorses] = useState<string[]>(["", ""]);
  const [trailer, setTrailer] = useState("");
  const [tack, setTack] = useState("");
  const [water, setWater] = useState("");
  const [other, setOther] = useState("");
  const [rating, setRating] = useState("");
  const [hitch, setHitch] = useState<Hitch>("bumper");
  const toLb = (v: number) => (units === "metric" ? kgToLb(v) : v);
  const wu = weightUnit(units);
  const waterGal = units === "metric" ? n(water) / 3.785411784 : n(water);
  const r = trailerCheck({
    horses: horses.map((h) => toLb(n(h))), trailerLb: toLb(n(trailer)), tackLb: toLb(n(tack) || 0), waterGal: waterGal || 0,
    otherLb: toLb(n(other) || 0), towRatingLb: toLb(n(rating)), hitch,
  });
  const fw = (lb: number) => formatWeight(lb, units);
  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-3">
        <legend className="mb-1 font-semibold">Horses</legend>
        {horses.map((h, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1"><Num id={`${id}-h${i}`} label={`Horse ${i + 1} weight`} unit={wu} value={h} set={(v) => setHorses(horses.map((x, j) => (j === i ? v : x)))} /></div>
            {horses.length > 1 && <button type="button" onClick={() => setHorses(horses.filter((_, j) => j !== i))} className="min-h-14 rounded-[12px] border-[1.5px] border-line px-3 font-semibold md:min-h-12">Remove<span className="sr-only"> horse {i + 1}</span></button>}
          </div>
        ))}
        {horses.length < 8 && <button type="button" onClick={() => setHorses([...horses, ""])} className="min-h-12 justify-self-start rounded-[12px] border-[1.5px] border-line px-4 font-semibold hover:bg-soft">Add a horse</button>}
      </fieldset>
      <Grid>
        <Num id={`${id}-t`} label="Empty trailer weight" unit={wu} value={trailer} set={setTrailer} hint="On the trailer's sticker or title (often called 'empty' or 'curb' weight)." />
        <Num id={`${id}-k`} label="Tack, hay and gear" unit={wu} value={tack} set={setTack} />
        <Num id={`${id}-w`} label="Water in tanks" unit={units === "metric" ? "litres" : "gallons"} value={water} set={setWater} hint={units === "metric" ? "Water weighs 1 kg a litre." : "Water weighs about 8.34 lb a gallon."} />
        <Num id={`${id}-o`} label="Anything else in the trailer" unit={wu} value={other} set={setOther} hint="Living quarters supplies, generator, people riding in the LQ." />
        <Num id={`${id}-r`} label="Truck's towing rating" unit={wu} value={rating} set={setRating} hint="In the owner's manual or on the maker's towing guide for your exact truck. Use the lower of the truck and hitch ratings." />
        <Field label="Hitch" htmlFor={`${id}-hi`}>
          <Select id={`${id}-hi`} value={hitch} onChange={(e) => setHitch(e.target.value as Hitch)}>
            <option value="bumper">Bumper pull</option><option value="gooseneck">Gooseneck or fifth wheel</option>
          </Select>
        </Field>
      </Grid>
      <Answer empty="Type the trailer weight and your truck's towing rating (and the horses) to check the load."
        tone={r?.status === "over" ? "bad" : r?.status === "tight" ? "warn" : "ok"}>
        {r && <>
          <Big>{r.status === "over" ? "Over the limit" : r.status === "tight" ? "Very close to the limit" : "Within the rating"}: {fw(r.total)}</Big>
          <p>That&rsquo;s {num(r.pctOfRating, 0)}% of the {fw(r.total + r.spare)} rating ({r.spare >= 0 ? `${fw(r.spare)} to spare` : `${fw(-r.spare)} too much`}). Horses {fw(r.horsesLb)}{r.waterLb ? `, water ${fw(r.waterLb)}` : ""}.</p>
          <p className="mt-1">{hitch === "gooseneck" ? "Pin" : "Tongue"} weight will be about {fw(r.tongueLow)} to {fw(r.tongueHigh)}. That counts against the truck&rsquo;s payload, along with everyone and everything in the cab and bed.</p>
          {r.status !== "ok" && <p className="mt-1 font-semibold">{r.status === "over" ? "Don't haul this load with this truck. Take something out or use a bigger truck." : "There's little room for error. Weigh the rig at a truck scale before a long trip."}</p>}
        </>}
      </Answer>
      <Source>your truck maker&rsquo;s towing guide and NHTSA&rsquo;s towing safety advice. Tongue weight is usually 10 to 15% of the loaded trailer for a bumper pull and 15 to 25% for a gooseneck. Also check the trailer&rsquo;s own GVWR and your tyres.</Source>
    </div>
  );
}

// ---- foaling -----------------------------------------------------------------------------------------
const fmtDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export function FoalingCalc({ today }: { today: string }) {
  const id = useId();
  const [bred, setBred] = useState("");
  const [last, setLast] = useState("");
  const r = foalingDates(bred, last || null);
  const days = r ? r.daysFrom(today) : null;
  return (
    <div className="grid gap-4">
      <Grid>
        <Field label="Bred on (or first breeding)" htmlFor={`${id}-b`}><TextInput id={`${id}-b`} type="date" value={bred} onChange={(e) => setBred(e.target.value)} /></Field>
        <Field label="Last breeding (optional)" htmlFor={`${id}-l`} hint="If she was bred more than once, the due date counts from the last."><TextInput id={`${id}-l`} type="date" value={last} min={bred || undefined} onChange={(e) => setLast(e.target.value)} aria-describedby={`${id}-l-hint`} /></Field>
      </Grid>
      <Answer empty="Pick the breeding date to see when the foal is due.">
        {r && <>
          <Big>Due about {fmtDate(r.due)}</Big>
          <p>Most mares foal between {fmtDate(r.early)} and {fmtDate(r.late)} ({GESTATION.early} to {GESTATION.late} days).{days !== null && days >= 0 && days <= 400 ? ` Today is day ${days}.` : ""}</p>
          <p className="mt-1">Ask your vet about a pregnancy check at 14 to 16 days and the pre-foaling vaccines about a month before the due date.</p>
        </>}
      </Answer>
      <Source>average gestation of about 340 days, with 320 to 370 days common. Maiden mares and mares foaling early in the year often go a little longer.</Source>
    </div>
  );
}

// ---- footing -----------------------------------------------------------------------------------------
export function FootingCalc({ units }: { units: Units }) {
  const id = useId();
  const [l, setL] = useState("");
  const [w, setW] = useState("");
  const [d, setD] = useState("");
  const [dens, setDens] = useState(String(units === "metric" ? DEFAULT_TONNES_PER_M3 : DEFAULT_TONS_PER_YD3));
  const us = units === "us" ? footingUS(n(l), n(w), n(d), n(dens)) : null;
  const m = units === "metric" ? footingMetric(n(l), n(w), n(d), n(dens)) : null;
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-l`} label="Arena length" unit={units === "metric" ? "m" : "ft"} value={l} set={setL} />
        <Num id={`${id}-w`} label="Arena width" unit={units === "metric" ? "m" : "ft"} value={w} set={setW} />
        <Num id={`${id}-d`} label="Depth of the new layer" unit={units === "metric" ? "cm" : "in"} value={d} set={setD} hint={units === "metric" ? "Often 5 to 10 cm of sand on a firm base." : "Often 2 to 4 inches of sand on a firm base."} />
        <Num id={`${id}-x`} label={units === "metric" ? "Weight per cubic metre" : "Weight per cubic yard"} unit={units === "metric" ? "tonnes" : "tons"} value={dens} set={setDens} hint="Ask your supplier for their number: it changes with the material and how wet it is." />
      </Grid>
      <Answer empty="Type the arena size and depth to see how much to order.">
        {us && <><Big>{num(us.yd3, 1)} cubic yards</Big><p>About {num(us.tons, 1)} tons at {dens} tons per cubic yard ({num(us.ft3, 0)} cubic feet). Order a little extra: footing packs down.</p></>}
        {m && <><Big>{num(m.m3, 1)} cubic metres</Big><p>About {num(m.tonnes, 1)} tonnes at {dens} tonnes per cubic metre. Order a little extra: footing packs down.</p></>}
      </Answer>
      <Source>length × width × depth. The default weight ({DEFAULT_TONS_PER_YD3} tons per cubic yard, {DEFAULT_TONNES_PER_M3} tonnes per cubic metre) is a common figure for dry sand; wet sand is heavier.</Source>
    </div>
  );
}
