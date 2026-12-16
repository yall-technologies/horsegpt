"use client";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/cx";
import type { AreaSlug } from "@/lib/areas";
import { CARE_KINDS, kindsForArea } from "@/lib/care-kinds";
import { AddEventForm } from "./add-event-form";
import { AddRecordForm, type HorseOption } from "./add-record-form";
import { Sheet } from "./sheet";

// Quick add (1.48: renamed on screen to "Log care or add a reminder" so it says what it does): one button that logs something that happened, or puts something coming up on the calendar.
export function QuickAdd({ horses, today, label = "Log care or add a reminder", area, defaultHorse, mode: startMode = "record", buttonClassName, startOpen }: {
  horses: HorseOption[]; today: string; label?: React.ReactNode; area?: AreaSlug; defaultHorse?: string | null; mode?: "record" | "event"; buttonClassName?: string; startOpen?: boolean;
}) {
  const [mode, setMode] = useState<"record" | "event">(startMode);
  const [done, setDone] = useState<{ n: number; msg: string }>({ n: 0, msg: "" });
  const [toast, setToast] = useState("");
  const finish = (msg: string) => { setDone((d) => ({ n: d.n + 1, msg })); setToast(msg); };
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const kinds = area ? kindsForArea(area) : CARE_KINDS.filter((k) => k.tab);
  return (
    <>
    <Sheet label={label} title={mode === "record" ? "Log care" : "Add to the calendar"} buttonClassName={buttonClassName} startOpen={startOpen} closeKey={done.n}>
      <div className="grid gap-5">
          <div role="radiogroup" aria-label="What are you adding" className="grid grid-cols-2 gap-1 rounded-[14px] border border-line bg-soft p-1">
            {([["record", "Something that happened"], ["event", "Something coming up"]] as const).map(([m, l]) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                className={cx("min-h-12 rounded-[10px] px-3 text-[15px] font-semibold", mode === m ? "bg-card text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink")}>
                {l}
              </button>
            ))}
          </div>
          {mode === "record" ? (
            <AddRecordForm horses={horses} kinds={kinds} area={area ?? "health"} defaultHorse={defaultHorse} today={today} onDone={finish} />
          ) : (
            <AddEventForm horses={horses} defaultArea={area ?? "health"} defaultHorse={defaultHorse} defaultDate={today} onDone={finish} />
          )}
        </div>
    </Sheet>
    {toast && (
      <p role="status" className="fixed inset-x-4 top-4 z-50 mx-auto max-w-[560px] rounded-[14px] border border-line bg-card px-4 py-3 text-[16px] font-semibold text-ink shadow-[var(--shadow-pop)]">{toast}</p>
    )}
    </>
  );
}
