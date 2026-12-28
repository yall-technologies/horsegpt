"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { longDate } from "@/lib/care-dates";
import { SHAPES, type Shape } from "../../domain/reel";
import type { VideoRules } from "../../domain/run-types";
import { MakeClip } from "./make-clip";
import { Preview } from "./preview";
import { NEW_EDIT, type ReelLook, type ReelRun, type RunEdit } from "./types";

const SHOWN = [["time", "Running time"], ["name", "Horse name"], ["date", "Date"], ["arena", "Arena"]] as const;

export function ReelEditor({ runs, songs, canShare }: { runs: ReelRun[]; songs: VideoRules["music"]; canShare: boolean }) {
  const id = useId();
  const [look, setLook] = useState<ReelLook>({ shape: "tall", time: true, name: true, date: true, arena: true });
  const [edits, setEdits] = useState<Record<string, RunEdit>>({});
  const [index, setIndex] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [song, setSong] = useState("");
  const run = runs[index] ?? runs[0];
  if (!run) return null;
  const mixed = new Set(runs.map((r) => r.pattern)).size > 1;
  const check = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label key={label} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-5 w-5" />{label}</label>
  );

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid content-start gap-3">
        {runs.length > 1 && (
          <div role="group" aria-label="Run to set up" className="flex flex-wrap gap-2">
            {runs.map((r, i) => <Button key={r.logId} size="sm" variant={i === index ? "primary" : "secondary"} aria-pressed={i === index} onClick={() => setIndex(i)}>{`${i + 1}. ${longDate(r.runOn)}`}</Button>)}
          </div>
        )}
        <Preview key={run.logId} run={run} look={look} edit={edits[run.logId] ?? NEW_EDIT} onEdit={(e) => setEdits((all) => ({ ...all, [run.logId]: e }))} />
        {(run.startMs === null || run.finishMs === null) && <p className="text-[15px] text-muted">This run has no start and finish marked, so the whole video is used and no running time shows.</p>}
      </div>

      <div className="grid content-start gap-4">
        <Field label="Shape" htmlFor={`${id}-shape`}>
          <Select id={`${id}-shape`} value={look.shape} onChange={(e) => setLook({ ...look, shape: e.target.value as Shape })}>
            {(Object.keys(SHAPES) as Shape[]).map((s) => <option key={s} value={s}>{SHAPES[s].name}</option>)}
          </Select>
        </Field>
        <fieldset className="flex flex-wrap gap-x-5">
          <legend className="font-semibold">Show on the clip</legend>
          {SHOWN.map(([key, label]) => check(label, look[key], (v) => setLook({ ...look, [key]: v })))}
        </fieldset>
        {check("Keep the sound from the videos", soundOn, setSoundOn)}
        {songs.length > 0 && (
          <Field label="Music" htmlFor={`${id}-song`}>
            <Select id={`${id}-song`} value={song} onChange={(e) => setSong(e.target.value)}>
              <option value="">No music</option>
              {songs.map((s) => <option key={s.url} value={s.url}>{s.name}</option>)}
            </Select>
          </Field>
        )}
        {mixed && <p className="text-[15px] text-muted">These runs are different patterns, so the clip has no best time card.</p>}
        <MakeClip runs={runs} look={look} edits={edits} soundOn={soundOn} songUrl={song || null} canShare={canShare} />
      </div>
    </div>
  );
}
