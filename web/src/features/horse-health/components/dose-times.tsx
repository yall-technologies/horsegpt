"use client";
import { doseTimes } from "@/lib/med-schedule";
import { stageStarts, type Slot, type Stage } from "../domain/stages";

const SHOWN = 8;
const words = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** The day and time of every dose, before anything is saved. */
export function DoseTimes({ first, stages, unit }: { first: Slot; stages: Stage[]; unit: string }) {
  if (!first.date || stages.some((s) => !(s.doses >= 1) || !(s.everyHours >= 1))) return null;
  const starts = stageStarts({ date: first.date, time: first.time || "07:00" }, stages);
  const all = stages.flatMap((s, i) => {
    const from = new Date(`${starts[i]?.date}T${starts[i]?.time}`);
    return Number.isNaN(+from) ? [] : doseTimes(from.toISOString(), s.everyHours, s.doses).map((at) => ({ at, amount: s.dose }));
  });
  const last = all.at(-1);
  if (!last) return null;
  return (
    <div className="rounded-[12px] border border-line bg-side p-3">
      <p className="font-semibold">Doses will be on:</p>
      <ol className="mt-1 grid gap-0.5 text-[16px]">
        {all.slice(0, SHOWN).map((x, i) => <li key={x.at} className="num">{i + 1}. {words(x.at)}{stages.length > 1 && x.amount ? `, ${x.amount}${unit ? ` ${unit}` : ""}` : ""}</li>)}
        {all.length > SHOWN && <li className="text-muted">...and {all.length - SHOWN} more, the last on {words(last.at)}</li>}
      </ol>
    </div>
  );
}
