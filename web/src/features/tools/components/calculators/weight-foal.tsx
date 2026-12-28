"use client";
import { useId, useState } from "react";
import { Answer, Grid, Num, Source, n } from "../calc-parts";
import { SaveToHorse } from "../horse-link";
import { FOAL_LAST_DAY, foalWeightLb } from "../../domain/weight";
import { cmToIn, smallLengthUnit, type Units } from "@/lib/units-system";
import { WeightFound } from "./weight-answer";

export function FoalWeight({ units }: { units: Units }) {
  const id = useId();
  const [girth, setGirth] = useState("");
  const [age, setAge] = useState("");
  const u = smallLengthUnit(units);
  const lb = foalWeightLb(units === "metric" ? cmToIn(n(girth)) : n(girth), n(age));
  const tooOld = n(age) > FOAL_LAST_DAY;
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-g`} label="Heart girth" unit={u} value={girth} set={setGirth} hint="All the way round, just behind the elbows." />
        <Num id={`${id}-a`} label="Age in days" value={age} set={setAge} />
      </Grid>
      <Answer empty={tooOld ? "This way is only for foals up to 90 days old. Use the tape or the type of horse." : "Type the girth and the age to see the weight."} tone={tooOld ? "warn" : "ok"}>
        {lb && <WeightFound lb={lb} units={units} />}
      </Answer>
      {lb ? <SaveToHorse kind="weight" result={`${Math.round(lb)} lb`} details={`Estimated for a foal ${age} days old from a heart girth of ${girth} ${u}.`} /> : null}
      <Source>EquiSearch, How to estimate a foal&apos;s weight.</Source>
    </div>
  );
}
