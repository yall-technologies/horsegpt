"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Answer, Big, Grid, Line, Num, Source, n } from "../calc-parts";
import { useToolHorse, weightText } from "../horse-link";
import { useToolsRules } from "../tools-rules";
import { feedPerDay } from "../../domain/feed";
import { formatWeight, kgToLb, weightUnit, type Units } from "@/lib/units-system";
import { HayToBuy } from "./hay-to-buy";

const PCT_STEP = 0.25;
/** The settings' range in quarter steps, with the usual percent among them. */
function percents(hay: { min: number; usual: number; max: number }): number[] {
  const steps = Array.from({ length: Math.floor((hay.max - hay.min) / PCT_STEP) + 1 }, (_, i) => hay.min + i * PCT_STEP);
  return [...new Set([...steps, hay.usual, hay.max])].sort((a, b) => a - b);
}

export function FeedCalc({ units }: { units: Units }) {
  const id = useId();
  const { hay } = useToolsRules();
  const horse = useToolHorse();
  const [w, setW] = useState(weightText(horse, units));
  const [pct, setPct] = useState(String(hay.usual));
  const r = feedPerDay(units === "metric" ? kgToLb(n(w)) : n(w), n(pct), hay);
  const fw = (v: number) => formatWeight(v, units, 1);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Body weight" unit={weightUnit(units)} value={w} set={setW} hint="Use the weight tape tool if you don't know it." />
        <Field label="Percent of body weight a day" htmlFor={`${id}-p`} hint="Easy keepers do well nearer the low end. Hard keepers and hard work need nearer the high end.">
          <Select id={`${id}-p`} value={pct} onChange={(e) => setPct(e.target.value)} aria-describedby={`${id}-p-hint`}>
            {percents(hay).map((p) => <option key={p} value={String(p)}>{p}%</option>)}
          </Select>
        </Field>
      </Grid>
      <Answer empty="Type the horse's weight to see how much hay a day.">
        {r && <>
          <Big><span>{fw(r.chosen)}</span> <span>of hay a day</span></Big>
          <Line label="Each of two feedings:">{fw(r.perFeeding2)}</Line>
          <Line label="Each of three feedings:">{fw(r.perFeeding3)}</Line>
          <Line label="Usual range a day:">{fw(r.min)} - {fw(r.max)}</Line>
          <p className="mt-1">Weigh a few flakes on a luggage scale: flakes vary a lot. Don&apos;t feed less than the low end of the range without talking to your vet.</p>
        </>}
      </Answer>
      <Source>University of Minnesota Extension and National Research Council, Nutrient Requirements of Horses, 2007. Grain and pasture count toward the total.</Source>
      <HayToBuy units={units} dayLb={r?.chosen ?? null} />
    </div>
  );
}
