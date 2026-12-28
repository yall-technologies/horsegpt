"use client";
import { useId, useState } from "react";
import { cx } from "@core/ui/cx";
import { Answer, Big, Choices, Grid, Line, Num, Source, n } from "../calc-parts";
import { useToolsRules } from "../tools-rules";
import { metersToFeet, strideCount, strideTable, type StrideFit, type StrideSize } from "../../domain/strides";
import { ftToM, lengthUnit, num, type Units } from "@/lib/units-system";
import { SizeField } from "./size-field";

// Course walk: type the distance (or count your walking steps) and see the strides.
const USUAL_STEP = { metric: "1", us: "3" };
const TONE: Record<StrideFit, "ok" | "warn" | "bad"> = { right: "ok", short: "warn", long: "warn", between: "warn", too_close: "bad", too_far: "bad" };

export function StrideCalc({ units }: { units: Units }) {
  const id = useId();
  const { strides } = useToolsRules();
  const metric = units === "metric";
  const [how, setHow] = useState<"measured" | "steps">("measured");
  const [dist, setDist] = useState("");
  const [steps, setSteps] = useState("");
  const [step, setStep] = useState(USUAL_STEP[units]);
  const [size, setSize] = useState<StrideSize>("horse");
  const raw = how === "measured" ? n(dist) : n(steps) * n(step);
  const len = (f: number) => (metric ? `${num(ftToM(f), 1)} m` : `${num(f, 1)} ft`);
  const r = strideCount(metric ? metersToFeet(raw) : raw, size, strides, len);
  const counted = !!r && r.strides > 0 && r.fit !== "too_far";
  return (
    <div className="grid gap-4">
      <Choices legend="How did you measure?" value={how} set={setHow} options={[["measured", metric ? "Tape or wheel (metres)" : "Tape or wheel (feet)"], ["steps", "Walking steps"]]} />
      <Grid>
        {how === "measured" ? (
          <Num id={`${id}-d`} label="Distance between the fences" unit={lengthUnit(units)} value={dist} set={setDist} hint="From the back of the first fence to the front of the next, on the line you'll ride." />
        ) : (
          <>
            <Num id={`${id}-s`} label="Number of walking steps" value={steps} set={setSteps} />
            <Num id={`${id}-l`} label="Your step length" unit={lengthUnit(units)} value={step} set={setStep} hint="Measure your step once with a tape." />
          </>
        )}
        <SizeField id={`${id}-z`} value={size} set={setSize} />
      </Grid>
      <Answer testId="stride-answer" empty="Type the distance to see how many strides it rides." tone={r ? TONE[r.fit] : "ok"}>
        {r && <>
          <Big>{counted ? <><span>{r.strides}</span> <span>{r.strides === 1 ? "stride" : "strides"}</span></> : "Check this line"}</Big>
          <Line label="Measured:">{len(metric ? metersToFeet(raw) : raw)}</Line>
          <p>{r.words}</p>
          {counted && <p className="mt-1 text-[15px]"><span>{`A normal ${r.strides}-stride for this size is`}</span> <span className="num">{len(r.idealFt)}</span></p>}
        </>}
      </Answer>
      <details className="rounded-[14px] border border-line bg-card p-4" open>
        <summary className="min-h-11 cursor-pointer font-semibold">Standard distances</summary>
        <table className="mt-2 w-full text-left text-[15px]">
          <thead><tr><th scope="col" className="py-1">Strides</th><th scope="col" className="py-1">Distance</th></tr></thead>
          <tbody>
            {strideTable(size, strides).map((row) => (
              <tr key={row.strides} className={cx("border-t border-line", r?.strides === row.strides && "font-bold")}><td className="py-1">{row.strides}</td><td className="py-1 num">{len(row.ft)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 text-[14px] text-muted">
          <Line label="Canter stride used:">{len(strides.ft[size])}</Line>
          <Line label="Landing and take-off together:">{len(strides.landTakeoffFt)}</Line>
          <p>Indoor arenas, deep footing and green horses ride shorter. Outside courses and big galloping horses ride longer.</p>
        </div>
      </details>
      <Source>USHJA course distances. Pony strides: Ohio 4-H over fences guidelines.</Source>
    </div>
  );
}
