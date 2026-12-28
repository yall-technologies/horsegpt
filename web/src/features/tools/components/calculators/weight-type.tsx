"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Answer, Grid, Line, Num, Source, n } from "../calc-parts";
import { SaveToHorse } from "../horse-link";
import { HORSE_TYPES, weightByType, type HorseType } from "../../domain/weight";
import { cmToIn, formatWeight, smallLengthUnit, type Units } from "@/lib/units-system";
import { WeightFound } from "./weight-answer";

export function TypeWeight({ units }: { units: Units }) {
  const id = useId();
  const [type, setType] = useState<HorseType>("stock");
  const [girth, setGirth] = useState("");
  const [length, setLength] = useState("");
  const [height, setHeight] = useState("");
  const [neck, setNeck] = useState("");
  const u = smallLengthUnit(units);
  const inches = (s: string) => (units === "metric" ? cmToIn(n(s)) : n(s));
  const r = weightByType(type, { girth: inches(girth), length: inches(length), height: inches(height), neck: inches(neck) });
  const label = HORSE_TYPES.find((t) => t.key === type)?.label ?? type;
  return (
    <div className="grid gap-4">
      <Grid>
        <Field label="Type of horse" htmlFor={`${id}-t`}>
          <Select id={`${id}-t`} value={type} onChange={(e) => setType(e.target.value as HorseType)}>
            {HORSE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </Select>
        </Field>
        <Num id={`${id}-g`} label="Heart girth" unit={u} value={girth} set={setGirth} hint="All the way round, just behind the elbow and over the withers." />
        <Num id={`${id}-l`} label="Body length" unit={u} value={length} set={setLength} hint="Point of the shoulder straight back to the point of the buttock." />
        <Num id={`${id}-h`} label="Height at the withers" unit={u} value={height} set={setHeight} hint="Ground to the top of the withers, standing square." />
        <Num id={`${id}-n`} label="Neck around" unit={u} value={neck} set={setNeck} hint="All the way round, halfway between the poll and the withers." />
      </Grid>
      <Answer empty="Type all four measurements to see the weight and the ideal weight.">
        {r && <>
          <WeightFound lb={r.lb} units={units} />
          <Line label="Ideal weight for this height and length:">{formatWeight(r.idealLb, units)}</Line>
        </>}
      </Answer>
      {r && <SaveToHorse kind="weight" result={`${Math.round(r.lb)} lb`}
        details={`Estimated by type (${label}): heart girth ${girth} ${u}, body length ${length} ${u}, height ${height} ${u}, neck ${neck} ${u}. Ideal weight ${formatWeight(r.idealLb, units)}.`} />}
      <Source>University of Minnesota Extension, Estimating horse bodyweight. Made from horses 3 years and older.</Source>
    </div>
  );
}
