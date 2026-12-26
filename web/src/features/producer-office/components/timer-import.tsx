"use client";
import { useState } from "react";
import { fmtTime, parseTimerExport } from "@/lib/producer-core";
import { Button } from "@core/ui/button";
import type { ScoreRun } from "../domain/day-run";

/** Reads a timer's file or pasted text into the time boxes; nothing saves until the office presses save. */
export function TimerImport({ runs, onFill }: { runs: ScoreRun[]; onFill: (byEntry: Record<string, string>) => void }) {
  const [paste, setPaste] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const read = async (file?: File | null) => {
    const text = file ? await file.text() : paste;
    if (!text.trim()) { setMessage("Pick the timer's file or paste its text first."); return; }
    const { by, rows, skipped } = parseTimerExport(text);
    const filled: Record<string, string> = {};
    let missed = 0;
    for (const row of rows) {
      const r = by === "back" ? runs.find((x) => x.back === String(row.key)) : runs.find((x) => x.draw === row.key);
      if (!r) { missed++; continue; }
      filled[r.entryId] = row.code ?? fmtTime(row.time);
    }
    const n = Object.keys(filled).length;
    onFill(filled);
    setMessage(n ? `${n} time${n > 1 ? "s" : ""} filled by ${by === "back" ? "back number" : "draw number"}${missed ? `, ${missed} didn't match a run` : ""}${skipped ? `, ${skipped} line${skipped > 1 ? "s" : ""} skipped` : ""}. Check them, then save.` : "No times matched a run. Lines should be a draw number and a time, like 3,15.234.");
  };
  return (
    <section aria-labelledby="imp-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
      <h2 id="imp-h" className="text-[19px]">Import times from a timer</h2>
      <p className="text-[15px]">Most timers export a CSV or text file. One run per line: the draw number (or back number, if the first line says &quot;back&quot;) and the time or NT. Direct Bluetooth or cable links to a timer aren&apos;t supported yet.</p>
      <div className="grid gap-1">
        <label htmlFor="imp-file" className="font-semibold">Timer export file</label>
        <input id="imp-file" type="file" accept=".csv,.txt,text/csv,text/plain" className="input min-h-14 py-3" onChange={(e) => void read(e.target.files?.[0])} />
      </div>
      <div className="grid gap-1">
        <label htmlFor="imp-paste" className="font-semibold">Or paste the text</label>
        <textarea id="imp-paste" value={paste} onChange={(e) => setPaste(e.target.value)} className="input min-h-24 py-3 num" placeholder={"draw,time\n1,15.234\n2,NT"} />
        <Button variant="secondary" className="justify-self-start" onClick={() => void read(null)}>Read pasted times</Button>
      </div>
      {message && <p role="status" className="font-semibold">{message}</p>}
    </section>
  );
}
