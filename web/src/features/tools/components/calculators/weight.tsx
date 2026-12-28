"use client";
import { useState } from "react";
import { Choices } from "../calc-parts";
import { useToolsRules } from "../tools-rules";
import { formatWeight, type Units } from "@/lib/units-system";
import { FoalWeight } from "./weight-foal";
import { TapeWeight } from "./weight-tape";
import { TypeWeight } from "./weight-type";

type Way = "tape" | "type" | "foal";
const WAYS = [["tape", "Tape, two measurements"], ["type", "By type of horse"], ["foal", "Foal up to 90 days"]] as const;

export function WeightCalc({ units }: { units: Units }) {
  const [way, setWay] = useState<Way>("tape");
  const { tapeErrorLb } = useToolsRules();
  return (
    <div className="grid gap-4">
      <Choices legend="Which way?" options={WAYS} value={way} set={setWay} />
      <p className="text-[15px]"><span>A tape can be off by about this much either way:</span> <span className="num font-semibold">{formatWeight(tapeErrorLb, units)}</span>. <span>A livestock scale is the only exact way.</span></p>
      {way === "tape" ? <TapeWeight units={units} /> : way === "type" ? <TypeWeight units={units} /> : <FoalWeight units={units} />}
    </div>
  );
}
