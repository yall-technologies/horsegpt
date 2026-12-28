"use client";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { Button } from "@core/ui/button";
import type { BarrelResult } from "./barrel-detect";
import type { Result, Step } from "./run-clock-core";
import { TIME_DECIMALS } from "../domain/units";

type Props = {
  id: string; result: Result; ok: boolean; totalS: number | null; totalPm: number | null; bTimes: (BarrelResult | null)[]; splitsS: number[] | null;
  frameCount: number; minFps: number; setI: Dispatch<SetStateAction<number>>; setStep: (s: Step) => void; timeAnother: () => void;
  /** The save form, shown when the run timed. */
  children: ReactNode;
};

export function RunClockResult({ id, result, ok, totalS, totalPm, bTimes, splitsS, frameCount, minFps, setI, setStep, timeAnother, children }: Props) {
  return (
              <section aria-labelledby={`${id}-res`} className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
          <h2 id={`${id}-res`} className="text-[19px]">Run time from the video</h2>
          {ok ? (
            <p className="text-[32px] font-bold leading-tight" data-testid="run-clock-total">
              {totalS!.toFixed(TIME_DECIMALS)} s <span className="text-[18px] font-semibold text-muted">± {totalPm!.toFixed(TIME_DECIMALS)} s</span>
            </p>
          ) : (
            <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">
              {!result.start.found ? `Start: ${result.start.note}` : !result.finish.found ? `Finish: ${result.finish.note}` : "The finish came before the start. Check the two line marks."} Move to a frame where the horse is near the line and mark it again.
            </p>
          )}
          <ul className="grid gap-1 text-[15px]">
            <li>
              <button type="button" className="underline" onClick={() => setI(result.start.frameBefore)}>Start</button>: nose crossed the line at {result.start.found ? `${result.start.t.toFixed(TIME_DECIMALS)} s in the video (± ${result.start.plusMinus.toFixed(TIME_DECIMALS)} s)` : "not found"}
            </li>
            <li>
              <button type="button" className="underline" onClick={() => setI(result.finish.frameBefore)}>Finish</button>: nose crossed the line at {result.finish.found ? `${result.finish.t.toFixed(TIME_DECIMALS)} s in the video (± ${result.finish.plusMinus.toFixed(TIME_DECIMALS)} s)` : "not found"}
            </li>
            {bTimes.map((b, k) => b && (
              <li key={k}>
                <button type="button" className="underline" onClick={() => setI(b.frame)}>Barrel {k + 1}</button>:{" "}
                {b.found && b.entrance && b.exit
                  ? <span data-testid={`run-clock-barrel-${k + 1}`}>in at {b.entrance.t.toFixed(TIME_DECIMALS)} s, out at {b.exit.t.toFixed(TIME_DECIMALS)} s (turn {b.t.toFixed(TIME_DECIMALS)} s ± {b.plusMinus.toFixed(TIME_DECIMALS)} s)</span>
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
          {ok && result.fps < minFps && <p className="rounded-[12px] border border-line bg-soft px-3 py-2">This video has fewer than {minFps} pictures a second, so treat the time as a rough estimate.</p>}
          {children}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setStep("start")}>Change the marks</Button>
            <Button type="button" variant="ghost" onClick={timeAnother}>Time another video</Button>
          </div>
        </section>
  );
}
