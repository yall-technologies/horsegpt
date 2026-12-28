import { cx } from "@core/ui/cx";
import { clock, distWords, speedWords, type Units } from "../../domain/ride-core";

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-[14px] font-semibold text-muted">{label}</span>
      <span className={cx("num font-bold leading-tight", big ? "text-[34px] max-[300px]:text-[26px]" : "text-[20px]")}>{value}</span>
    </div>
  );
}

export function Numbers({ elapsedMs, distanceM, nowMps, avgMps, bpm, units }: { elapsedMs: number; distanceM: number; nowMps: number; avgMps: number; bpm: number | null; units: Units }) {
  return (
    <section aria-label="Ride numbers" className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4 max-[300px]:grid-cols-1 max-[300px]:p-2">
      <Stat big label="Time" value={clock(elapsedMs)} />
      <Stat big label="Distance" value={distWords(distanceM, units)} />
      <Stat label="Speed now" value={speedWords(nowMps, units)} />
      <Stat label="Average" value={speedWords(avgMps, units)} />
      {bpm !== null && <Stat label="Heart rate" value={`${bpm} a minute`} />}
    </section>
  );
}
