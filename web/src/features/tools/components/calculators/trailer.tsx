"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Answer, Big, Grid, Line, Num, Source, n } from "../calc-parts";
import { useToolsRules } from "../tools-rules";
import type { Hitch } from "../../config/tools-defaults";
import { trailerCheck } from "../../domain/trailer";
import { formatWeight, kgToLb, lToGal, num, weightUnit, type Units } from "@/lib/units-system";

const MOST_HORSES = 8;
const VERDICT = { over: "Over the limit", tight: "Very close to the limit", ok: "Within the rating" };

export function TrailerCalc({ units }: { units: Units }) {
  const id = useId();
  const { tow } = useToolsRules();
  const [horses, setHorses] = useState<string[]>(["", ""]);
  const [trailer, setTrailer] = useState("");
  const [tack, setTack] = useState("");
  const [water, setWater] = useState("");
  const [other, setOther] = useState("");
  const [rating, setRating] = useState("");
  const [hitch, setHitch] = useState<Hitch>("bumper");
  const metric = units === "metric";
  const toLb = (v: number) => (metric ? kgToLb(v) : v);
  const wu = weightUnit(units);
  const waterGal = metric ? lToGal(n(water)) : n(water);
  const r = trailerCheck({
    horses: horses.map((h) => toLb(n(h))), trailerLb: toLb(n(trailer)), tackLb: toLb(n(tack)), waterGal, otherLb: toLb(n(other)), towRatingLb: toLb(n(rating)), hitch,
  }, tow);
  const fw = (lb: number) => formatWeight(lb, units);
  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-3">
        <legend className="mb-1 font-semibold">Horses</legend>
        {horses.map((h, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1"><Num id={`${id}-h${i}`} label={`Horse ${i + 1} weight`} unit={wu} value={h} set={(v) => setHorses(horses.map((x, j) => (j === i ? v : x)))} /></div>
            {horses.length > 1 && <button type="button" onClick={() => setHorses(horses.filter((_, j) => j !== i))} className="min-h-14 rounded-[12px] border-[1.5px] border-line px-3 font-semibold md:min-h-12"><span>Remove</span><span className="sr-only"> horse {i + 1}</span></button>}
          </div>
        ))}
        {horses.length < MOST_HORSES && <button type="button" onClick={() => setHorses([...horses, ""])} className="min-h-12 justify-self-start rounded-[12px] border-[1.5px] border-line px-4 font-semibold hover:bg-soft">Add a horse</button>}
      </fieldset>
      <Grid>
        <Num id={`${id}-t`} label="Empty trailer weight" unit={wu} value={trailer} set={setTrailer} hint="On the trailer's sticker or title (often called empty or curb weight)." />
        <Num id={`${id}-k`} label="Tack, hay and gear" unit={wu} value={tack} set={setTack} />
        <Num id={`${id}-w`} label="Water in tanks" unit={metric ? "litres" : "gallons"} value={water} set={setWater} hint="We add the weight of the water for you." />
        <Num id={`${id}-o`} label="Anything else in the trailer" unit={wu} value={other} set={setOther} hint="Living quarters supplies, generator and the like." />
        <Num id={`${id}-r`} label="Truck's towing rating" unit={wu} value={rating} set={setRating} hint="In the owner's manual or the maker's towing guide for your exact truck. Use the lower of the truck and hitch ratings." />
        <Field label="Hitch" htmlFor={`${id}-hi`}>
          <Select id={`${id}-hi`} value={hitch} onChange={(e) => setHitch(e.target.value as Hitch)}>
            <option value="bumper">Bumper pull</option><option value="gooseneck">Gooseneck or fifth wheel</option>
          </Select>
        </Field>
      </Grid>
      <Answer empty="Type the trailer weight and your truck's towing rating (and the horses) to check the load."
        tone={r?.status === "over" ? "bad" : r?.status === "tight" ? "warn" : "ok"}>
        {r && <>
          <Big><span>{VERDICT[r.status]}</span>: <span>{fw(r.total)}</span></Big>
          <Line label="Share of the towing rating:">{num(r.pctOfRating, 0)}%</Line>
          {r.spare >= 0 ? <Line label="Room to spare:">{fw(r.spare)}</Line> : <Line label="Too much by:">{fw(-r.spare)}</Line>}
          <Line label="Horses:">{fw(r.horsesLb)}</Line>
          {r.waterLb > 0 && <Line label="Water:">{fw(r.waterLb)}</Line>}
          <Line label={hitch === "gooseneck" ? "Pin weight, about:" : "Tongue weight, about:"}>{fw(r.tongueLow)} - {fw(r.tongueHigh)}</Line>
          <p className="mt-1">That weight also counts against the truck&apos;s payload, along with everyone and everything in the cab and bed.</p>
          {r.status !== "ok" && <p className="mt-1 font-semibold">{r.status === "over" ? "Don't haul this load with this truck. Take something out or use a bigger truck." : "There's little room for error. Weigh the rig at a truck scale before a long trip."}</p>}
        </>}
      </Answer>
      <Source>AQHA safe hauling for the share of the trailer that sits on the truck. Also check your truck maker&apos;s towing guide, the trailer&apos;s own weight rating and your tires.</Source>
    </div>
  );
}
