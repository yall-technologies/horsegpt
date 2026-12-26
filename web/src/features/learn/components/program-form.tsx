"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui";
import { QuickForm } from "./quick-form";
import { ArenaDrawing } from "./arena-drawing";
import { ProgramLine } from "./program-line";
import { saveProgram } from "../actions/teach";
import type { Program } from "../data/together";
import { blankRow, itemsFrom, moved, rowsFrom, type ProgramKind, type Row } from "../domain/program";

const TITLE_MAX = 120;
const ABOUT_MAX = 600;
const WEEKS_MAX = 52;
const WEEKS_USUAL = 4;
const LINES_MAX = 60;

/** Add a program to a course, or change one that is passed in. */
export function ProgramForm({ courseId, program }: { courseId: string; program?: Program }) {
  const id = useId();
  const [kind, setKind] = useState<ProgramKind>(program?.kind ?? "conditioning");
  const [rows, setRows] = useState<Row[]>(() => (program?.items?.length ? rowsFrom(program.items) : [blankRow(0)]));
  const [picked, setPicked] = useState(0);
  const routine = kind === "routine";
  const change = (key: number, part: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...part } : r)));
  const add = () => setRows((all) => {
    const key = Math.max(-1, ...all.map((r) => r.key)) + 1;
    setPicked(key);
    return [...all, { ...blankRow(key), day: all[all.length - 1]?.day ?? 0 }];
  });
  const pickedAt = rows.findIndex((r) => r.key === picked);
  const drawn = itemsFrom(rows, kind).map((r) => ({ ...r }));
  return (
    <QuickForm action={saveProgram} keep={Boolean(program)} label={program ? "Save program" : "Add program"} variant="secondary"
      hidden={{ course_id: courseId, ...(program ? { id: program.id } : {}), items: JSON.stringify(itemsFrom(rows, kind)) }}
      onDone={program ? undefined : () => { setRows([blankRow(0)]); setPicked(0); }}>
      <div className="field">
        <label htmlFor={`${id}-k`}>Kind of program</label>
        <select id={`${id}-k`} name="kind" className="input" value={kind} onChange={(e) => setKind(e.target.value === "routine" ? "routine" : "conditioning")}>
          <option value="conditioning">Conditioning plan</option>
          <option value="routine">Arena routine</option>
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <div className="field"><label htmlFor={`${id}-t`}>Program name</label>
          <input id={`${id}-t`} name="title" className="input" maxLength={TITLE_MAX} defaultValue={program?.title} required /></div>
        <div className="field"><label htmlFor={`${id}-w`}>Weeks</label>
          <input id={`${id}-w`} name="weeks" type="number" inputMode="numeric" min={1} max={WEEKS_MAX} className="input" defaultValue={program?.weeks ?? WEEKS_USUAL} required /></div>
      </div>
      <div className="field"><label htmlFor={`${id}-a`}>About it (optional)</label>
        <textarea id={`${id}-a`} name="about" rows={2} maxLength={ABOUT_MAX} className="input resize-y py-3" defaultValue={program?.about} /></div>
      {routine && (
        <div className="grid gap-2">
          <p className="text-[15px] text-muted">Tap the drawing to set the spot for line {Math.max(0, pickedAt) + 1}.</p>
          <ArenaDrawing items={drawn} onPick={(x, y) => change(picked, { x, y })} />
        </div>
      )}
      <ol className="grid gap-3">
        {rows.map((r, i) => (
          <li key={r.key}>
            <ProgramLine row={r} n={i + 1} count={rows.length} routine={routine} picked={r.key === picked}
              onChange={(part) => change(r.key, part)} onPick={() => setPicked(r.key)}
              onMove={(by) => setRows((all) => moved(all, i, by))}
              onRemove={() => { setRows((all) => all.filter((x) => x.key !== r.key)); if (r.key === picked) setPicked(rows[i === 0 ? 1 : 0]?.key ?? 0); }} />
          </li>
        ))}
      </ol>
      {rows.length < LINES_MAX && <Button size="sm" icon="plus" onClick={add} className="justify-self-start">Add a line</Button>}
    </QuickForm>
  );
}
