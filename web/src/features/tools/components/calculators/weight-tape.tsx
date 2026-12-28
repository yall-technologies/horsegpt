"use client";
import { useId, useState } from "react";
import { Answer, Grid, Num, Source, n } from "../calc-parts";
import { SaveToHorse } from "../horse-link";
import { weightTapeFromCm, weightTapeLb } from "../../domain/weight";
import { smallLengthUnit, type Units } from "@/lib/units-system";
import { WeightFound } from "./weight-answer";

export function TapeWeight({ units }: { units: Units }) {
  const id = useId();
  const [g, setG] = useState("");
  const [l, setL] = useState("");
  const u = smallLengthUnit(units);
  const lb = units === "metric" ? weightTapeFromCm(n(g), n(l)) : weightTapeLb(n(g), n(l));
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-g`} label="Heart girth" unit={u} value={g} set={setG} hint="Tape all the way round, just behind the elbow and over the withers. Read it as the horse breathes out." />
        <Num id={`${id}-l`} label="Body length" unit={u} value={l} set={setL} hint="Point of the shoulder straight back to the point of the buttock." />
      </Grid>
      <Answer empty={units === "metric" ? "Type both measurements in centimetres to see the weight." : "Type both measurements in inches to see the weight."}>
        {lb && <WeightFound lb={lb} units={units} />}
      </Answer>
      {lb ? <SaveToHorse kind="weight" result={`${Math.round(lb)} lb`} details={`Estimated with the weight tape: heart girth ${g} ${u}, body length ${l} ${u}.`} /> : null}
      <Source>Carroll and Huntington, Equine Veterinary Journal, 1988, as printed by University of Arkansas Extension. How far off a tape can be: eXtension HorseQuest. For adult horses.</Source>
    </div>
  );
}
