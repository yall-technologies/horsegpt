"use client";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { editRunAction, type RunEdit } from "../../actions/edit-run";
import type { Pattern, RunDetail } from "../../domain/run-types";
import { TagPicker } from "./tag-picker";

const NAME_MAX = 120;
const NOTES_MAX = 4000;
type Props = { run: RunDetail; horses: { id: string; name: string }[]; patterns: Pattern[]; ground: string[]; tags: string[]; tagsMax: number };

/** The facts of a run, changed by its rider. */
export function RunFactsForm({ run, horses, patterns, ground, tags, tagsMax }: Props) {
  const id = useId();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null);
  const [f, setF] = useState({
    animal: run.animal_id ?? "", run_on: run.run_on, arena: run.arena ?? "", place: run.place ?? "", event_name: run.event_name ?? "",
    ground: run.ground ?? "", pattern: run.pattern, size: run.size ?? "", with_mount: run.with_mount, notes: run.notes ?? "",
  });
  const [picked, setPicked] = useState(run.tags);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((o) => ({ ...o, [k]: v }));
  const sizes = patterns.find((p) => p.key === f.pattern)?.sizes ?? [];
  const text = (k: "arena" | "place" | "event_name", label: string) => (
    <Field label={label} htmlFor={`${id}-${k}`}><TextInput id={`${id}-${k}`} value={f[k]} maxLength={NAME_MAX} onChange={(e) => set(k, e.target.value)} /></Field>
  );

  function save(e: React.FormEvent) {
    e.preventDefault();
    setNote(null);
    const { animal, ...rest } = f;
    const change: RunEdit = { ...rest, tags: picked };
    // The horse is sent only when it was changed, so saving other facts never takes it off.
    if (animal !== (run.animal_id ?? "")) change.animal = animal || null;
    start(async () => {
      const r = await editRunAction(run.log_id, change);
      setNote(r.ok ? { ok: true, message: "The run is up to date." } : { ok: false, message: r.error });
      if (r.ok) router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="grid gap-3">
      <h3 className="text-[17px]">Change the details</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Horse" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} value={f.animal} onChange={(e) => set("animal", e.target.value)}>
            <option value="">No horse</option>
            {run.animal_id && !horses.some((h) => h.id === run.animal_id) && <option value={run.animal_id}>{run.horse_name ?? "This horse"}</option>}
            <HorseOptions horses={horses} />
          </Select>
        </Field>
        <Field label="Date" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} type="date" required value={f.run_on} onChange={(e) => set("run_on", e.target.value)} /></Field>
        {text("arena", "Arena")}
        {text("place", "Place (town)")}
        {text("event_name", "Event")}
        <Field label="Ground" htmlFor={`${id}-ground`}>
          <Select id={`${id}-ground`} value={f.ground} onChange={(e) => set("ground", e.target.value)}>
            <option value="">Not said</option>
            {[...new Set([...ground, ...(run.ground ? [run.ground] : [])])].map((g) => <option key={g} value={g}>{g}</option>)}
          </Select>
        </Field>
        <Field label="Pattern" htmlFor={`${id}-pattern`}>
          <Select id={`${id}-pattern`} value={f.pattern} onChange={(e) => setF((o) => ({ ...o, pattern: e.target.value, size: patterns.find((p) => p.key === e.target.value)?.sizes[0]?.key ?? "" }))}>
            {!patterns.some((p) => p.key === run.pattern) && <option value={run.pattern}>{run.pattern}</option>}
            {patterns.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Pattern size" htmlFor={`${id}-size`}>
          <Select id={`${id}-size`} value={f.size} onChange={(e) => set("size", e.target.value)}>
            <option value="">Not said</option>
            {sizes.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </Select>
        </Field>
      </div>
      <TagPicker choices={tags} value={picked} max={tagsMax} onChange={setPicked} />
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-6 w-6" checked={f.with_mount} onChange={(e) => set("with_mount", e.target.checked)} />A GoPro or camera mount was used</label>
      <Field label="Notes (only you see these here)" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} value={f.notes} maxLength={NOTES_MAX} onChange={(e) => set("notes", e.target.value)} /></Field>
      <div><Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save details"}</Button></div>
      <FormNote result={note} />
    </form>
  );
}
