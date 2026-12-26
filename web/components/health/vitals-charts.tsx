"use client";
import { useMemo, useState } from "react";
import { VitalsChart } from "./vitals-chart";
import { Button } from "@core/ui/button";
import { baselineOf, CHART_RANGES, readingsToCsv, series, vitalSpec, weightChange, withinDays, VITALS, VITAL_KEYS, type AgeGroup, type Reading, type VitalRanges } from "@/lib/vitals";

// Charts for each vital over 30, 90 or 365 days, and a button that downloads every reading as a spreadsheet file.
export function VitalsCharts({ readings, today, age, name, ranges }: { readings: Reading[]; today: string; age: AgeGroup; name: string; ranges?: VitalRanges }) {
  const [days, setDays] = useState<number>(90);
  const charts = useMemo(() => VITAL_KEYS.map((k) => {
    const all = series(readings, k);
    const b = k === "weight" ? null : baselineOf(all.map((p) => p.value), k);
    return { k, all, pts: withinDays(all, days, today), own: b ? { lo: b.lo, hi: b.hi } : null };
  }).filter((c) => c.all.length > 0), [readings, days, today]);
  const download = () => {
    const blob = new Blob([readingsToCsv(readings)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "horse"}-vitals-${today}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="How far back to chart" className="flex gap-2">
          {CHART_RANGES.map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={`min-h-12 min-w-16 rounded-[12px] border-[1.5px] px-4 font-semibold ${days === d ? "border-teal bg-teal-soft" : "border-line bg-card hover:bg-soft"}`}>{d} days</button>
          ))}
        </div>
        <Button icon="doc" onClick={download}>Download readings (CSV)</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {charts.map(({ k, pts, own }) => (
          <div key={k} className="min-w-0 rounded-[16px] border border-line bg-card p-4">
            <h3 className="mb-1 text-[18px]">{VITALS[k].label}<span className="ml-2 text-[14.5px] font-normal text-muted">{VITALS[k].unit}</span></h3>
            {k === "weight" && weightChange(pts) && <p className="mb-1 text-muted">{weightChange(pts)!.words}</p>}
            {pts.length === 0 ? <p className="text-muted">No {VITALS[k].label.toLowerCase()} readings in the last {days} days. Try a longer range.</p>
              : <VitalsChart points={pts} vkey={k} title={VITALS[k].label} age={age} own={own} ranges={ranges} />}
            {vitalSpec(k, age, ranges).low != null && <p className="mt-1 text-[14.5px] text-muted">Shaded: usual for a {age === "adult" ? "resting adult" : age}.</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
