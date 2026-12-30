"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { cx } from "@core/ui/cx";
import { SaveToHorse, useToolHorse, weightText } from "./horse-link";
import { NumberField } from "@/components/care/number-field";
import { HORSE_LB, TUBE_LB, TUBE_MARK_LB, numberIn, rangeIn } from "@/lib/read-number";
import { HEIGHT_IN, HENNEKE, TAPE_IN, dewormerDose, feedPerDay, heightAll, waterGallons, weightTapeFromCm, weightTapeLb, type WaterLoad } from "@/lib/tools/calc";
import { cmToIn, formatHeight, formatVolumeL, formatWeight, galToL, inToCm, kgToLb, lbToKg, num, parseHands, weightUnit, type Units } from "@/lib/units-system";

// The barn calculators. Each one: clear inputs, an explained answer that updates as you type, and where the
// number comes from. Weights and lengths follow the member's units.
import { Answer, Big, Grid, Num, Source, weightRange } from "./calc-parts";
export { FoalingCalc, FootingCalc, TrailerCalc } from "./calculators-more";

// ---- weight tape -------------------------------------------------------------------------------------
export function WeightCalc({ units }: { units: Units }) {
  const id = useId();
  const [g, setG] = useState("");
  const [l, setL] = useState("");
  const u = units === "metric" ? "cm" : "in";
  const tape = units === "metric" ? rangeIn(TAPE_IN, inToCm) : TAPE_IN;
  const lb = units === "metric" ? weightTapeFromCm(numberIn(g, tape), numberIn(l, tape)) : weightTapeLb(numberIn(g, tape), numberIn(l, tape));
  const horse = useToolHorse();
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-g`} label="Heart girth" unit={u} value={g} set={setG} range={tape} hint="Tape all the way round, just behind the elbow and over the withers. Read it as the horse breathes out." />
        <Num id={`${id}-l`} label="Body length" unit={u} value={l} set={setL} range={tape} hint="Point of the shoulder straight back to the point of the buttock." />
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
  const range = weightRange(HORSE_LB, units);
  const lb = units === "metric" ? kgToLb(numberIn(w, range)) : numberIn(w, range);
  const r = feedPerDay(lb, +pct);
  const fw = (v: number) => formatWeight(v, units, 1);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Body weight" unit={weightUnit(units)} value={w} set={setW} range={range} hint="Use the weight tape tool if you don't know it." />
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
  const range = weightRange(HORSE_LB, units);
  const lb = units === "metric" ? kgToLb(numberIn(w, range)) : numberIn(w, range);
  const r = waterGallons(lb, load);
  const v = (gal: number) => formatVolumeL(galToL(gal), units, 0);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Body weight" unit={weightUnit(units)} value={w} set={setW} range={range} />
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
  const [wRange, tRange, sRange] = [HORSE_LB, TUBE_LB, TUBE_MARK_LB].map((x) => weightRange(x, units));
  const tubeLb = toLb(numberIn(tube, tRange)), stepLb = toLb(numberIn(step, sRange));
  const r = dewormerDose(toLb(numberIn(w, wRange)), tubeLb, stepLb);
  const fw = (lb: number) => formatWeight(lb, units);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Horse's weight" unit={weightUnit(units)} value={w} set={setW} range={wRange!} />
        <Num id={`${id}-t`} label="One tube treats up to" unit={weightUnit(units)} value={tube} set={setTube} range={tRange!} hint="Printed on the box or tube, for example 'one syringe treats up to 1,250 lb'." />
        <Num id={`${id}-s`} label="Marks on the plunger every" unit={weightUnit(units)} value={step} set={setStep} range={sRange!} hint="The weight steps on the dial or ring. Often 250 lb (or 100 kg)." />
      </Grid>
      <Answer tone={stepLb > tubeLb ? "warn" : "ok"} empty={stepLb > tubeLb ? "The marks can't be more than what one whole tube treats. Check the tube." : "Type the horse's weight, what one tube treats and the marks on the plunger."}>
        {r && <>
          <Big><span>{r.tubes}</span> <span>{r.tubes > 1 ? "tubes: dose for" : "tube: dose for"}</span> <span>{fw(r.setFor)}</span></Big>
          <p>
            {r.fullTubes > 0 && <><span>Full tubes to give:</span> <span>{r.fullTubes}.</span> </>}
            {r.ringAt && <><span>{r.fullTubes > 0 ? "Set the ring on the next tube to this mark:" : "Set the ring on the tube to this mark:"}</span> <span>{fw(r.ringAt)}</span></>}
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
  const range = from === "cm" ? rangeIn(HEIGHT_IN, inToCm) : HEIGHT_IN;
  const inches = from === "hands" ? parseHands(v) : from === "in" ? numberIn(v, range) : cmToIn(numberIn(v, range));
  const h = inches ? heightAll(inches) : null;
  return (
    <div className="grid gap-4">
      <Grid>
        <Field label="I have the height in" htmlFor={`${id}-f`}>
          <Select id={`${id}-f`} value={from} onChange={(e) => { setFrom(e.target.value as typeof from); setV(""); }}>
            <option value="hands">Hands (like 15.2)</option><option value="in">Inches</option><option value="cm">Centimetres</option>
          </Select>
        </Field>
        {from === "hands" ? (
          <Field label="Height at the withers" htmlFor={`${id}-v`} hint="15.2 means 15 hands 2 inches. The number after the dot is 0, 1, 2 or 3.">
            <TextInput id={`${id}-v`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} aria-describedby={`${id}-v-hint`} />
          </Field>
        ) : <NumberField id={`${id}-v`} label="Height at the withers" value={v} set={setV} range={range} />}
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
