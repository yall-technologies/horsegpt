"use client";
import { useId, useState } from "react";
import { Answer, Big, Grid, Line, Num, Source, n } from "../calc-parts";
import { hayToBuy } from "../../domain/feed";
import { formatWeight, kgToLb, lbToKg, num, weightUnit, type Units } from "@/lib/units-system";

const KG_PER_TONNE = 1000;
const TENTHS = 10;

/** Hay for a herd over a number of days. Starts from the day's answer above; typing over it wins. */
export function HayToBuy({ units, dayLb }: { units: Units; dayLb: number | null }) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [horses, setHorses] = useState("1");
  const [days, setDays] = useState("");
  const [waste, setWaste] = useState("");
  const [bale, setBale] = useState("");
  const metric = units === "metric";
  const toLb = (v: number) => (metric ? kgToLb(v) : v);
  const fromAnswer = dayLb ? String(Math.round((metric ? lbToKg(dayLb) : dayLb) * TENTHS) / TENTHS) : "";
  const day = typed ?? fromAnswer;
  const r = hayToBuy({ lbPerDay: toLb(n(day)), horses: n(horses), days: n(days), wastePct: n(waste) || 0, baleLb: toLb(n(bale)) });
  return (
    <section aria-labelledby={`${id}-h`} className="grid gap-4 border-t border-line pt-4">
      <h2 id={`${id}-h`} className="text-[19px]">Hay to buy</h2>
      <Grid>
        <Num id={`${id}-p`} label="Hay a horse eats a day" unit={weightUnit(units)} value={day} set={setTyped} hint="Filled in from the answer above. Change it if you like." />
        <Num id={`${id}-n`} label="Number of horses" value={horses} set={setHorses} />
        <Num id={`${id}-d`} label="Number of days" value={days} set={setDays} />
        <Num id={`${id}-w`} label="Percent wasted" value={waste} set={setWaste} hint="Hay dropped or left uneaten. Leave empty for none." />
        <Num id={`${id}-b`} label="One bale weighs" unit={weightUnit(units)} value={bale} set={setBale} hint="Leave empty if you buy by weight." />
      </Grid>
      <Answer testId="hay-buy-answer" empty="Type the number of days to see how much hay to buy.">
        {r && <>
          <Big>{formatWeight(r.lb, units)}</Big>
          {metric ? <Line label="Tonnes:">{num(lbToKg(r.lb) / KG_PER_TONNE, 2)}</Line> : <Line label="Tons:">{num(r.tons, 2)}</Line>}
          {r.bales !== null && <Line label="Bales, rounded up:">{num(r.bales)}</Line>}
          <Line label="Of that, eaten:">{formatWeight(r.eaten, units)}</Line>
        </>}
      </Answer>
      <Source>pounds a day, times horses, times days, plus what gets wasted.</Source>
    </section>
  );
}
