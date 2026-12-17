"use client";
import { useId, useState, type ReactNode } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { cx } from "@/components/ui/cx";
import { SaveToHorse, useToolHorse, weightText } from "./horse-link";
import {
  DEFAULT_TONNES_PER_M3, DEFAULT_TONS_PER_YD3, GESTATION, HENNEKE, dewormerDose, feedPerDay, foalingDates, footingMetric, footingUS,
  heightAll, trailerCheck, waterGallons, weightTapeFromCm, weightTapeLb, type Hitch, type WaterLoad,
} from "@/lib/tools/calc";
import {
  cmToIn, formatHeight, formatVolumeL, formatWeight, galToL, kgToLb, lbToKg, num, parseHands, weightUnit, type Units,
} from "@/lib/units-system";

// The barn calculators. Each one: clear inputs, an explained answer that updates as you type, and where the
// number comes from. Weights and lengths follow the member's units.

const n = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/,/g, "")));

function Answer({ children, empty, tone = "ok" }: { children?: ReactNode; empty: string; tone?: "ok" | "warn" | "bad" }) {
  return (
    <div role="status" aria-live="polite" data-testid="calc-answer"
      className={cx("rounded-[14px] border p-4",
        !children ? "border-line bg-side text-muted" : tone === "bad" ? "border-[#E7B8B1] bg-error-soft" : tone === "warn" ? "border-gold-line bg-gold-soft" : "border-[#B9D8BF] bg-ok-soft")}>
      {children ?? empty}
    </div>
  );
}
const Big = ({ children }: { children: ReactNode }) => <p className="num text-[26px] font-bold leading-tight md:text-[30px]">{children}</p>;
const Source = ({ children }: { children: ReactNode }) => <p className="text-[14px] text-muted">Where this comes from: {children}</p>;
const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;

function Num({ id, label, value, set, unit, hint, step = "any", min = "0" }: {
  id: string; label: string; value: string; set: (v: string) => void; unit?: string; hint?: string; step?: string; min?: string;
}) {
  return (
    <Field label={unit ? `${label} (${unit})` : label} htmlFor={id} hint={hint}>
      <TextInput id={id} inputMode="decimal" type="number" step={step} min={min} value={value} onChange={(e) => set(e.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined} />
    </Field>
  );
}

// ---- weight tape -------------------------------------------------------------------------------------
export function WeightCalc({ units }: { units: Units }) {
  const id = useId();
  const [g, setG] = useState("");
  const [l, setL] = useState("");
  const u = units === "metric" ? "cm" : "in";
  const lb = units === "metric" ? weightTapeFromCm(n(g), n(l)) : weightTapeLb(n(g), n(l));
  const horse = useToolHorse();
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-g`} label="Heart girth" unit={u} value={g} set={setG} hint="Tape all the way round, just behind the elbow and over the withers. Read it as the horse breathes out." />
        <Num id={`${id}-l`} label="Body length" unit={u} value={l} set={setL} hint="Point of the shoulder straight back to the point of the buttock." />
      </Grid>
      <Answer empty={`Type both measurements in ${units === "metric" ? "centimetres" : "inches"} to see the weight.`}>
        {lb && <>
          <Big>About {formatWeight(lb, units)}</Big>
          <p>{units === "metric" ? `(${num(lb, 0)} lb)` : `(${num(lbToKg(lb), 0)} kg)`}. Most horses fall within about 5% of this. A livestock scale is the only exact way.</p>
        </>}
      </Answer>
      {horse && lb ? <SaveToHorse kind="weight" result={`${Math.round(lb)} lb`} details={`Estimated with the weight tape: heart girth ${g} ${u}, body length ${l} ${u}. Tape estimates are within about 5%.`} /> : null}
      <Source>weight (lb) = heart girth (in) × heart girth (in) × body length (in) ÷ 330, from Carroll and Huntington, Equine Veterinary Journal, 1988. Made for adult horses: it reads off for foals, minis and heavily pregnant mares.</Source>
    </div>
  );
}

// ---- body condition ----------------------------------------------------------------------------------
export function BodyConditionCalc() {
  const [score, setScore] = useState<number | null>(null);
  const h = HENNEKE.find((x) => x.score === score);
  return (
    <div className="grid gap-4">
      <fieldset>
        <legend className="mb-2 font-semibold">Pick the score that looks most like your horse</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-9">
          {HENNEKE.map((x) => (
            <button key={x.score} type="button" aria-pressed={score === x.score} onClick={() => setScore(x.score)}
              className={cx("min-h-14 rounded-[12px] border-[1.5px] text-[20px] font-bold",
                score === x.score ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>
              <span className="sr-only">Score </span>{x.score}
            </button>
          ))}
        </div>
      </fieldset>
      <Answer empty="Tap a number to read what it looks like and what to do." tone={h && (h.score <= 3 || h.score >= 8) ? "bad" : h && (h.score === 4 || h.score === 7) ? "warn" : "ok"}>
        {h && <>
          <p className="text-[20px] font-bold">{h.score}: {h.name}</p>
          <p className="mt-1"><span className="font-semibold">Looks and feels like: </span>{h.looks}</p>
          <p className="mt-1"><span className="font-semibold">What to do: </span>{h.advice}</p>
        </>}
      </Answer>
      {h && <SaveToHorse kind="body_condition" result={`${h.score} of 9 (${h.name})`} details="Scored by eye and hand with the Henneke scale." />}
      <details className="rounded-[14px] border border-line bg-card p-4">
        <summary className="min-h-11 cursor-pointer font-semibold">See all nine scores</summary>
        <ol className="mt-2 grid gap-2">
          {HENNEKE.map((x) => <li key={x.score}><span className="font-semibold">{x.score}. {x.name}.</span> {x.looks}</li>)}
        </ol>
      </details>
      <Source>the Henneke body condition scale (Henneke and others, Equine Veterinary Journal, 1983). Feel with your hand as well as looking: a winter coat hides a lot. Score 5 is ideal for most horses; 4 to 6 is normal.</Source>
    </div>
  );
}

// ---- feed per day ------------------------------------------------------------------------------------
export function FeedCalc({ units }: { units: Units }) {
  const id = useId();
  const horse = useToolHorse();
  const [w, setW] = useState(weightText(horse, units));
  const [pct, setPct] = useState("2");
  const lb = units === "metric" ? kgToLb(n(w)) : n(w);
  const r = feedPerDay(lb, n(pct));
  const fw = (v: number) => formatWeight(v, units, 1);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Body weight" unit={weightUnit(units)} value={w} set={setW} hint="Use the weight tape tool if you don't know it." />
        <Field label="Percent of body weight a day" htmlFor={`${id}-p`} hint="2% suits most horses. Easy keepers nearer 1.5%, hard keepers and hard work up to 2.5%.">
          <Select id={`${id}-p`} value={pct} onChange={(e) => setPct(e.target.value)} aria-describedby={`${id}-p-hint`}>
            {["1.5", "1.75", "2", "2.25", "2.5"].map((p) => <option key={p} value={p}>{p}%</option>)}
          </Select>
        </Field>
      </Grid>
      <Answer empty="Type the horse's weight to see how much hay a day.">
        {r && <>
          <Big>{fw(r.chosen)} of hay a day</Big>
          <p>That&rsquo;s about {fw(r.perFeeding2)} each at two feedings, or {fw(r.perFeeding3)} each at three. The usual range is {fw(r.min)} to {fw(r.max)} a day.</p>
          <p className="mt-1">Weigh a few flakes on a luggage scale: flakes vary a lot. Never go below {fw(r.min)} of forage without talking to your vet.</p>
        </>}
      </Answer>
      <Source>National Research Council, Nutrient Requirements of Horses (2007): forage at 1.5 to 2.5% of body weight a day. Grain and pasture count toward the total; ask your vet or a nutritionist for a full ration.</Source>
    </div>
  );
}

// ---- water -------------------------------------------------------------------------------------------
export function WaterCalc({ units }: { units: Units }) {
  const id = useId();
  const horse = useToolHorse();
  const [w, setW] = useState(weightText(horse, units));
  const [load, setLoad] = useState<WaterLoad>("rest");
  const lb = units === "metric" ? kgToLb(n(w)) : n(w);
  const r = waterGallons(lb, load);
  const v = (gal: number) => formatVolumeL(galToL(gal), units, 0);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Body weight" unit={weightUnit(units)} value={w} set={setW} />
        <Field label="Weather and work" htmlFor={`${id}-l`}>
          <Select id={`${id}-l`} value={load} onChange={(e) => setLoad(e.target.value as WaterLoad)}>
            <option value="rest">Cool weather, light work</option>
            <option value="hot_or_work">Hot weather or regular work</option>
            <option value="hard">Hot and hard work</option>
          </Select>
        </Field>
      </Grid>
      <Answer empty="Type the horse's weight to see a normal day's drinking.">
        {r && <>
          <Big>{v(r.low)} to {v(r.high)} a day</Big>
          <p>Always have clean water out. A horse drinking much less than usual, or not drinking at all, is a reason to call your vet, especially with signs of colic.</p>
          <p className="mt-1">Nursing mares and horses on dry hay only can need more. Many horses drink less when the water is very cold.</p>
        </>}
      </Answer>
      <Source>National Research Council (2007): about 0.5 to 1 US gallon per 100 lb a day at rest; heat and work can double it or more. These are typical ranges, not a target to hold a horse to.</Source>
    </div>
  );
}

// ---- dewormer ----------------------------------------------------------------------------------------
export function DewormerCalc({ units }: { units: Units }) {
  const id = useId();
  const horse = useToolHorse();
  const [w, setW] = useState(weightText(horse, units));
  const [tube, setTube] = useState("");
  const [step, setStep] = useState(units === "metric" ? "100" : "250");
  const toLb = (v: number) => (units === "metric" ? kgToLb(v) : v);
  const r = dewormerDose(toLb(n(w)), toLb(n(tube)), toLb(n(step)));
  const fw = (lb: number) => formatWeight(lb, units);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Horse's weight" unit={weightUnit(units)} value={w} set={setW} />
        <Num id={`${id}-t`} label="One tube treats up to" unit={weightUnit(units)} value={tube} set={setTube} hint="Printed on the box or tube, for example 'one syringe treats up to 1,250 lb'." />
        <Num id={`${id}-s`} label="Marks on the plunger every" unit={weightUnit(units)} value={step} set={setStep} hint="The weight steps on the dial or ring. Often 250 lb (or 100 kg)." />
      </Grid>
      <Answer empty="Type the horse's weight and what one tube treats.">
        {r && <>
          <Big>{r.tubes > 1 ? `${r.tubes} tubes` : "1 tube"}: dose for {fw(r.setFor)}</Big>
          <p>
            {r.fullTubes > 0 && <>Give {r.fullTubes} full {r.fullTubes === 1 ? "tube" : "tubes"}{r.ringAt ? ", then " : "."}</>}
            {r.ringAt && <>set the ring on {r.fullTubes > 0 ? "the next" : "the"} tube to the {fw(r.ringAt)} mark.</>}
          </p>
          <p className="mt-1">We round up to the next mark: under-dosing leaves worms alive and helps them become resistant. Always follow the label and your vet&rsquo;s worming plan (a fecal egg count tells you who really needs it).</p>
        </>}
      </Answer>
      {r && <SaveToHorse kind="deworm" result={`${r.tubes > 1 ? `${r.tubes} tubes` : "1 tube"}, dosed for ${fw(r.setFor)}`} details={`Dose worked out for ${fw(r.setFor)} body weight, rounded up to the next mark. Product not recorded: add it on the care record.`} />}
      <Source>the product&rsquo;s own label. This tool only does the arithmetic: it doesn&rsquo;t know your product, so check the label for age limits, pregnant mares and how often it can be given.</Source>
    </div>
  );
}

// ---- height ------------------------------------------------------------------------------------------
export function HeightCalc({ units }: { units: Units }) {
  const id = useId();
  const [from, setFrom] = useState<"hands" | "in" | "cm">(units === "metric" ? "cm" : "hands");
  const [v, setV] = useState("");
  const inches = from === "hands" ? parseHands(v) : from === "in" ? n(v) : cmToIn(n(v));
  const h = inches ? heightAll(inches) : null;
  return (
    <div className="grid gap-4">
      <Grid>
        <Field label="I have the height in" htmlFor={`${id}-f`}>
          <Select id={`${id}-f`} value={from} onChange={(e) => { setFrom(e.target.value as typeof from); setV(""); }}>
            <option value="hands">Hands (like 15.2)</option><option value="in">Inches</option><option value="cm">Centimetres</option>
          </Select>
        </Field>
        <Field label="Height at the withers" htmlFor={`${id}-v`} hint={from === "hands" ? "15.2 means 15 hands 2 inches. The number after the dot is 0, 1, 2 or 3." : undefined}>
          <TextInput id={`${id}-v`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} aria-describedby={from === "hands" ? `${id}-v-hint` : undefined} />
        </Field>
      </Grid>
      <Answer empty={from === "hands" && v && !h ? "In hands, the number after the dot is inches and only goes 0 to 3 (15.4 would be 16.0)." : "Type a height to convert it."} tone={from === "hands" && v && !h ? "warn" : "ok"}>
        {h && <>
          <Big>{formatHeight(h.inches, units)}</Big>
          <p>{h.hands} hands = {num(h.inches, 1)} inches = {num(h.cm, 1)} cm. Under 14.2 hands (58 in, 147 cm) is usually called a pony.</p>
        </>}
      </Answer>
      <Source>1 hand is exactly 4 inches, and 1 inch is exactly 2.54 cm.</Source>
    </div>
  );
}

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
