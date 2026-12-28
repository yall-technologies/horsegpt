"use client";
import { useId, useState } from "react";
import { Answer, Big, Choices, Grid, Line, Num, Source, n } from "../calc-parts";
import { useToolsRules } from "../tools-rules";
import type { PoleGait } from "../../config/tools-defaults";
import { groundPoles, type StrideSize } from "../../domain/strides";
import { ftToM, num, type Units } from "@/lib/units-system";
import { SizeField } from "./size-field";

const GAITS = [["walk", "Walk"], ["trot", "Trot"], ["canter", "Canter"]] as const;
const USUAL_COUNT = "4";

export function GroundPoles({ units }: { units: Units }) {
  const id = useId();
  const rules = useToolsRules();
  const [gait, setGait] = useState<PoleGait>("trot");
  const [count, setCount] = useState(USUAL_COUNT);
  const [size, setSize] = useState<StrideSize>("horse");
  const r = groundPoles(gait, n(count), size, rules);
  const len = (f: number) => (units === "metric" ? `${num(ftToM(f), 2)} m` : `${num(f, 2)} ft`);
  return (
    <div className="grid gap-4">
      <h2 className="text-[19px]">Ground poles</h2>
      <Choices legend="Gait" options={GAITS} value={gait} set={setGait} />
      <Grid>
        <Num id={`${id}-n`} label="Number of poles" value={count} set={setCount} />
        <SizeField id={`${id}-z`} value={size} set={setSize} />
      </Grid>
      <Answer testId="poles-answer" empty="Type a whole number of poles from 2 to 20.">
        {r && <>
          <Big>{len(r.low)} - {len(r.high)}</Big>
          <p>Apart, from the middle of one pole to the middle of the next.</p>
          <Line label="Room the whole row takes:">{len(r.rowLow)} - {len(r.rowHigh)}</Line>
          <p className="mt-1">Start in the middle and move the poles to suit your horse&apos;s stride.</p>
        </>}
      </Answer>
      <Source>walk and trot from USHJA, canter from Horse Illustrated. Pony spacing follows the pony&apos;s canter stride.</Source>
    </div>
  );
}
