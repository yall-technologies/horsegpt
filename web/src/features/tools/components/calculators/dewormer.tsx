"use client";
import { useId, useState } from "react";
import { Answer, Big, Grid, Line, Num, Source, n } from "../calc-parts";
import { SaveToHorse, useToolHorse, weightText } from "../horse-link";
import { TUBE_MARK, dewormerDose } from "../../domain/feed";
import { formatWeight, kgToLb, weightUnit, type Units } from "@/lib/units-system";

export function DewormerCalc({ units }: { units: Units }) {
  const id = useId();
  const horse = useToolHorse();
  const [w, setW] = useState(weightText(horse, units));
  const [tube, setTube] = useState("");
  const [step, setStep] = useState(String(units === "metric" ? TUBE_MARK.kg : TUBE_MARK.lb));
  const toLb = (v: number) => (units === "metric" ? kgToLb(v) : v);
  const r = dewormerDose(toLb(n(w)), toLb(n(tube)), toLb(n(step)));
  const fw = (lb: number) => formatWeight(lb, units);
  const tubes = r ? `${r.tubes} ${r.tubes === 1 ? "tube" : "tubes"}` : "";
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-w`} label="Horse's weight" unit={weightUnit(units)} value={w} set={setW} />
        <Num id={`${id}-t`} label="One tube treats up to" unit={weightUnit(units)} value={tube} set={setTube} hint="Printed on the box or tube." />
        <Num id={`${id}-s`} label="Marks on the plunger every" unit={weightUnit(units)} value={step} set={setStep} hint="The weight steps on the dial or ring." />
      </Grid>
      <Answer empty="Type the horse's weight and what one tube treats.">
        {r && <>
          <Big>{tubes}</Big>
          <Line label="Dose for:">{fw(r.setFor)}</Line>
          {r.fullTubes > 0 && <Line label="Full tubes to give:">{r.fullTubes}</Line>}
          {r.ringAt && <Line label={r.fullTubes > 0 ? "Then set the ring on the next tube to:" : "Set the ring on the tube to:"}>{fw(r.ringAt)}</Line>}
          <p className="mt-1">We round up to the next mark: under-dosing leaves worms alive and helps them become resistant. Always follow the label and your vet&apos;s worming plan.</p>
        </>}
      </Answer>
      {r && <SaveToHorse kind="deworm" result={`${tubes}, dosed for ${fw(r.setFor)}`} details={`Dose worked out for ${fw(r.setFor)} body weight, rounded up to the next mark. Product not recorded: add it on the care record.`} />}
      <Source>the product&apos;s own label. This tool only does the arithmetic, so check the label for age limits, pregnant mares and how often to give it.</Source>
    </div>
  );
}
