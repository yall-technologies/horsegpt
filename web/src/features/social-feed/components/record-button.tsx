"use client";
import { Button } from "@core/ui/button";
import { clock } from "../domain/attachment";
import { useRecorder, type Recording } from "./use-recorder";

/** Starts and stops a sound recording, and says how long it has run. */
export function RecordButton({ label, most, onDone, disabled }: { label: string; most: number; onDone: (r: Recording) => void; disabled?: boolean }) {
  const r = useRecorder(onDone, most);
  return (
    <div className="flex flex-wrap items-center gap-3">
      {r.recording
        ? <><Button variant="primary" icon="stop" onClick={r.stop}>Stop recording</Button><span role="timer" className="num font-semibold text-error">{clock(r.seconds)}</span><span className="text-[14.5px] text-muted">Stops by itself at {clock(most)}</span></>
        : <Button size="sm" icon="mic" disabled={disabled} onClick={() => void r.start()}>{label}</Button>}
      {r.problem && <p role="alert" className="error-box basis-full">{r.problem}</p>}
    </div>
  );
}
