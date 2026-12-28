"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Answer, Big, Grid, Num, Source, n } from "../calc-parts";
import { useToolHorse, weightText } from "../horse-link";
import { useToolsRules } from "../tools-rules";
import type { WaterLoad } from "../../config/tools-defaults";
import { waterGallons } from "../../domain/feed";
import { formatVolumeL, galToL, kgToLb, weightUnit, type Units } from "@/lib/units-system";

const LOADS: Record<WaterLoad, string> = {
  rest: "Cool weather, light work", hot_or_work: "Hot weather or regular work", hard: "Hot and hard work", cold: "Cold weather", pregnant: "Pregnant, last months", nursing: "Nursing a foal",
};

export function WaterCalc({ units }: { units: Units }) {
  const id = useId();
  const { water } = useToolsRules();
  const horse = useToolHorse();
  const [w, setW] = useState(weightText(horse, units));
  const [load, setLoad] = useState<WaterLoad>("rest");
  const r = waterGallons(units === "metric" ? kgToLb(n(w)) : n(w), load, water);
  const v = (gal: number) => formatVolumeL(galToL(gal), units, 0);
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Body weight" unit={weightUnit(units)} value={w} set={setW} />
        <Field label="Weather, work or foal" htmlFor={`${id}-l`}>
          <Select id={`${id}-l`} value={load} onChange={(e) => setLoad(e.target.value as WaterLoad)}>
            {(Object.keys(LOADS) as WaterLoad[]).map((k) => <option key={k} value={k}>{LOADS[k]}</option>)}
          </Select>
        </Field>
      </Grid>
      <Answer empty="Type the horse's weight to see a normal day's drinking.">
        {r && <>
          <Big>{v(r.low)} - {v(r.high)}</Big>
          <p><span>A day.</span> <span>Always have clean water out. A horse drinking much less than usual, or not drinking at all, is a reason to call your vet, especially with signs of colic.</span></p>
        </>}
      </Answer>
      <Source>National Research Council, 2007, table for a 1,000 lb horse, in University of Tennessee Extension SP794. These are typical ranges.</Source>
    </div>
  );
}
