"use client";
import { Big } from "../calc-parts";
import { formatWeight, type Units } from "@/lib/units-system";

/** The weight in the member's units, with the other one beside it. */
export function WeightFound({ lb, units }: { lb: number; units: Units }) {
  return (
    <>
      <Big><span>About</span> <span>{formatWeight(lb, units)}</span></Big>
      <p className="num">({formatWeight(lb, units === "metric" ? "us" : "metric")})</p>
    </>
  );
}
