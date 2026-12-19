"use client";
import { MS_PER_SECOND } from "../domain/media";

// Before sending a voice message: keep from / to (whole seconds). The file is sent whole; players start and stop at
// the kept part, so nothing is lost if the sender trimmed too much.
export type Trim = { start: number; end: number };

export function VoiceTrim({ seconds, trim, onChange }: { seconds: number; trim: Trim; onChange: (t: Trim) => void }) {
  const field = "grid gap-1 text-[14.5px] font-semibold";
  return (
    <fieldset className="grid gap-2 rounded-[12px] border border-line px-3 py-2">
      <legend className="px-1 text-[14.5px] font-semibold">Trim</legend>
      <label className={field}>Start at <span className="num">{trim.start}s</span>
        <input type="range" min={0} max={Math.max(0, trim.end - 1)} value={trim.start} className="min-h-11"
          onChange={(e) => onChange({ ...trim, start: Number(e.target.value) })} />
      </label>
      <label className={field}>End at <span className="num">{trim.end}s</span>
        <input type="range" min={trim.start + 1} max={seconds} value={trim.end} className="min-h-11"
          onChange={(e) => onChange({ ...trim, end: Number(e.target.value) })} />
      </label>
    </fieldset>
  );
}

// The trim fields a voice piece carries (none when nothing was cut).
export function trimFields(t: Trim, seconds: number): { trim_start_ms?: number; trim_end_ms?: number } {
  return {
    ...(t.start > 0 ? { trim_start_ms: t.start * MS_PER_SECOND } : {}),
    ...(t.end < seconds ? { trim_end_ms: t.end * MS_PER_SECOND } : {}),
  };
}
