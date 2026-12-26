"use client";
import { useId, useState } from "react";
import { Answer, Big, Grid, Line, Num, Source, n } from "../calc-parts";
import { useToolsRules } from "../tools-rules";
import { footingMetric, footingUS, tonnesPerM3, tonsPerYd3 } from "../../domain/footing";
import { lengthUnit, num, smallLengthUnit, type Units } from "@/lib/units-system";

export function FootingCalc({ units }: { units: Units }) {
  const id = useId();
  const { sandLbFt3 } = useToolsRules();
  const metric = units === "metric";
  const [l, setL] = useState("");
  const [w, setW] = useState("");
  const [d, setD] = useState("");
  const [dens, setDens] = useState(String(metric ? tonnesPerM3(sandLbFt3) : tonsPerYd3(sandLbFt3)));
  const us = metric ? null : footingUS(n(l), n(w), n(d), n(dens));
  const m = metric ? footingMetric(n(l), n(w), n(d), n(dens)) : null;
  return (
    <div className="grid gap-4">
      <Grid>
        <Num id={`${id}-l`} label="Arena length" unit={lengthUnit(units)} value={l} set={setL} />
        <Num id={`${id}-w`} label="Arena width" unit={lengthUnit(units)} value={w} set={setW} />
        <Num id={`${id}-d`} label="Depth of the new layer" unit={smallLengthUnit(units)} value={d} set={setD} />
        <Num id={`${id}-x`} label={metric ? "Weight per cubic metre" : "Weight per cubic yard"} unit={metric ? "tonnes" : "tons"} value={dens} set={setDens} hint="Filled in for dry sand. Your supplier's number is better: it changes with the material and how wet it is." />
      </Grid>
      <Answer empty="Type the arena size and depth to see how much to order.">
        {us && <><Big><span>{num(us.yd3, 1)}</span> <span>cubic yards</span></Big><Line label="Tons, about:">{num(us.tons, 1)}</Line><Line label="Cubic feet:">{num(us.ft3, 0)}</Line></>}
        {m && <><Big><span>{num(m.m3, 1)}</span> <span>cubic metres</span></Big><Line label="Tonnes, about:">{num(m.tonnes, 1)}</Line></>}
        {(us || m) && <p className="mt-1">Order a little extra: footing packs down.</p>}
      </Answer>
      <Source>length times width times depth. Sand weight: Engineering ToolBox, dirt and mud densities.</Source>
    </div>
  );
}
