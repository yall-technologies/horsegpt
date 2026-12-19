"use client";
import { useId, useState } from "react";
import { REPEATS } from "../domain/repeat";

// "Send later" in the send box: a date and time on this phone's clock (sent as an exact moment) and how often.
// Leave it closed to send now.
export function ScheduleFields() {
  const [at, setAt] = useState("");
  const id = useId();
  const iso = at && !Number.isNaN(Date.parse(at)) ? new Date(at).toISOString() : "";
  return (
    <details className="text-[14.5px]" onToggle={(e) => { if (!(e.currentTarget as HTMLDetailsElement).open) setAt(""); }}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Send later</summary>
      <div className="flex flex-wrap items-end gap-2 pt-1">
        <label htmlFor={`${id}-at`} className="grid gap-1">When
          <input id={`${id}-at`} type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className="input min-h-11" />
        </label>
        <label htmlFor={`${id}-rep`} className="grid gap-1">Repeat
          <select id={`${id}-rep`} name="repeat" className="input min-h-11 w-auto">
            {REPEATS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>
        <input type="hidden" name="send_at" value={iso} />
        {iso && <p className="w-full text-muted">Tap Send to schedule it.</p>}
      </div>
    </details>
  );
}
