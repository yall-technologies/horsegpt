"use client";
import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import type { BarrelResult } from "./barrel-detect";
import type { Result, Step } from "./run-clock-core";
import { HorseOptions } from "@/components/horses/horse-options";

type Props = {
  id: string; result: Result; ok: boolean; totalS: number | null; totalPm: number | null; bTimes: (BarrelResult | null)[]; splitsS: number[] | null;
  frameCount: number; fileName: string; today: string; horses: { id: string; name: string }[];
  horse: string; setHorse: (v: string) => void; date: string; setDate: (v: string) => void;
  saveAction: (fd: FormData) => void; saveResult: { ok: boolean; message: string } | null; saving: boolean; savedId: string | null;
  setI: Dispatch<SetStateAction<number>>; setStep: (s: Step) => void; timeAnother: () => void;
};

export function RunClockResult({ id, result, ok, totalS, totalPm, bTimes, splitsS, frameCount, fileName, today, horses, horse, setHorse, date, setDate, saveAction, saveResult, saving, savedId, setI, setStep, timeAnother }: Props) {
  return (
              <section aria-labelledby={`${id}-res`} className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
          <h2 id={`${id}-res`} className="text-[19px]">Run time from the video</h2>
          {ok ? (
            <p className="text-[32px] font-bold leading-tight" data-testid="run-clock-total">
              {totalS!.toFixed(3)} s <span className="text-[18px] font-semibold text-muted">± {totalPm!.toFixed(3)} s</span>
            </p>
          ) : (
            <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">
              {!result.start.found ? `Start: ${result.start.note}` : !result.finish.found ? `Finish: ${result.finish.note}` : "The finish came before the start. Check the two line marks."} Move to a frame where the horse is near the line and mark it again.
            </p>
          )}
          <ul className="grid gap-1 text-[15px]">
            <li>
              <button type="button" className="underline" onClick={() => setI(result.start.frameBefore)}>Start</button>: nose crossed the line at {result.start.found ? `${result.start.t.toFixed(3)} s in the video (± ${result.start.plusMinus.toFixed(3)} s)` : "not found"}
            </li>
            <li>
              <button type="button" className="underline" onClick={() => setI(result.finish.frameBefore)}>Finish</button>: nose crossed the line at {result.finish.found ? `${result.finish.t.toFixed(3)} s in the video (± ${result.finish.plusMinus.toFixed(3)} s)` : "not found"}
            </li>
            {bTimes.map((b, k) => b && (
              <li key={k}>
                <button type="button" className="underline" onClick={() => setI(b.frame)}>Barrel {k + 1}</button>:{" "}
                {b.found && b.entrance && b.exit
                  ? <span data-testid={`run-clock-barrel-${k + 1}`}>in at {b.entrance.t.toFixed(3)} s, out at {b.exit.t.toFixed(3)} s (turn {b.t.toFixed(3)} s ± {b.plusMinus.toFixed(3)} s)</span>
                  : <span>not found{b.note ? ` (${b.note})` : ""}</span>}
              </li>
            ))}
          </ul>
          {splitsS && (
            <p className="text-[15px]" data-testid="run-clock-splits">
              Splits (to the middle of each barrel, entrance to exit): {splitsS.map((v, k) => `${["Barrel 1", "Barrel 2", "Barrel 3", "Home"][k]} ${v.toFixed(2)}`).join(" · ")}
            </p>
          )}
          <p className="text-[14px] text-muted">
            How: {frameCount} real frames ({result.fps.toFixed(2)} per second){result.skipped ? `, ${result.skipped} skipped by this device while reading (the ± is wider there)` : ""}. Tap Start or Finish to see the frame: the yellow line is your timer line, carried with the camera; the blue ring is the nose it found; near a barrel the red line is the line through the barrel that the horse goes in and out across. The ± is the frame-to-frame math only; if your line marks are off, both ends shift the same way, so the run time changes much less than each end.
          </p>
          {ok && (
            <form action={saveAction} className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="source" value="video" />
              <input type="hidden" name="pattern" value="barrels" />
              <input type="hidden" name="ms" value={Math.round(totalS! * 1000)} />
              <input type="hidden" name="splits" value={splitsS ? splitsS.map((v) => Math.round(v * 1000)).join(",") : ""} />
              <input type="hidden" name="notes" value={`Timed from the video, frame by frame: ${totalS!.toFixed(3)} s ± ${totalPm!.toFixed(3)} s (start ${result.start.t.toFixed(3)} s, finish ${result.finish.t.toFixed(3)} s in ${fileName}).${splitsS ? ` Barrels in/out: ${bTimes.map((b, k) => (b?.entrance && b.exit ? `B${k + 1} ${b.entrance.t.toFixed(3)}/${b.exit.t.toFixed(3)}` : "")).filter(Boolean).join(", ")}.` : ""}`} />
              <Field label="Horse" htmlFor={`${id}-horse`}>
                <Select id={`${id}-horse`} name="horse" value={horse} onChange={(e) => setHorse(e.target.value)}>
                  <option value="">No horse</option>
                  <HorseOptions horses={horses} />
                </Select>
              </Field>
              <Field label="Date of the run" htmlFor={`${id}-date`}>
                <TextInput id={`${id}-date`} name="date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <div className="flex items-end">
                <Button type="submit" variant="primary" disabled={saving || Boolean(savedId)} className="w-full">{savedId ? "Saved" : saving ? "Saving…" : "Save to run log"}</Button>
              </div>
              <div className="sm:col-span-3"><FormNote result={saveResult} /></div>
              {savedId && <p className="sm:col-span-3 text-[15px]">See it in your <Link href="/tools/runs">run log</Link>.</p>}
            </form>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setStep("start")}>Change the marks</Button>
            <Button type="button" variant="ghost" onClick={timeAnother}>Time another video</Button>
          </div>
        </section>
  );
}
