"use client";
import { formatMs } from "@/lib/tools/runs";
import type { RunMark } from "../../domain/run-types";
import { seekTo } from "../seek";
import { crossingLines } from "./crossing-lines";

/** Every crossing. Tapping one moves the video to that moment. */
export function Crossings({ marks, startMs, turnWord }: { marks: RunMark[]; startMs: number | null; turnWord: string }) {
  if (!marks.length) return null;
  return (
    <div className="grid gap-2">
      <h3 className="text-[17px]">Crossings</h3>
      <p className="text-[14px] text-muted">Tap one to see that moment in the video.</p>
      <ul className="grid gap-1">
        {crossingLines(marks, startMs, turnWord).map((c) => (
          <li key={c.key}>
            <button type="button" onClick={() => seekTo(c.at)} className="flex min-h-11 w-full flex-wrap items-center gap-x-3 rounded-[12px] border border-line bg-card px-3 py-2 text-left hover:bg-soft">
              <span className="font-semibold">{c.spot}</span>
              <span className="text-muted">{c.part}</span>
              <span className="ml-auto tabular-nums">{formatMs(c.ms)} {c.from}</span>
              <span className="w-full text-[13px] text-muted">{c.hand ? "Set by a person" : "Found by the app"}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
