"use client";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { editRunAction } from "../../actions/edit-run";
import { clock } from "../../domain/kinds";
import { FIGURE_POINTS, type Figure, type FigurePoint, type NPoint, type RunNumbers } from "../../domain/run-types";
import { spotName } from "../../domain/scorecard";
import { FIGURE_BONES, FIGURE_NAMES, MAX_FIGURES, mergeFigure } from "../../domain/turn-math";
import { Marks, SAME_PICTURE_MS, SaveNote, useSave, type PictureTools } from "./panel-kit";

type Draft = { at_ms: number; points: Figure["points"]; next: number };
const EMPTY: Draft = { at_ms: 0, points: {}, next: 0 };
type Props = { logId: string; numbers: RunNumbers; turns: number; turnWord: string; picture: PictureTools };

/** A stick figure of horse and rider, placed one point at a time on a paused picture. */
export function FigurePanel({ logId, numbers, turns, turnWord, picture }: Props) {
  const id = useId();
  const spots = ["start", ...Array.from({ length: turns }, (_, i) => `b${i + 1}`), "finish"];
  const [spot, setSpot] = useState("start");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const saving = useSave();
  const saved = numbers.figures?.find((f) => f.spot === spot);
  const current: FigurePoint | undefined = FIGURE_POINTS[draft.next];
  const placed = Object.values(draft.points) as NPoint[];
  const onPicture = Math.abs(draft.at_ms - picture.atMs) < SAME_PICTURE_MS;
  const lines = FIGURE_BONES.flatMap(([a, b]) => { const from = draft.points[a], to = draft.points[b]; return from && to ? [[from, to] as [NPoint, NPoint]] : []; });
  const merged = mergeFigure(numbers.figures, { at_ms: draft.at_ms, spot, points: draft.points });

  const place = () => picture.pick((p, atMs) => setDraft((d) => {
    // A tap on another moment starts the figure over, so one figure never mixes two pictures.
    const base = Object.keys(d.points).length && Math.abs(d.at_ms - atMs) >= SAME_PICTURE_MS ? EMPTY : d;
    const name = FIGURE_POINTS[base.next];
    return name ? { at_ms: atMs, points: { ...base.points, [name]: p }, next: base.next + 1 } : base;
  }));
  const back = () => setDraft((d) => {
    const name = FIGURE_POINTS[d.next - 1];
    if (!name) return d;
    const points = { ...d.points };
    delete points[name];
    return { ...d, points, next: d.next - 1 };
  });
  const open = (f: Figure) => { picture.seek(f.at_ms); setDraft({ at_ms: f.at_ms, points: f.points, next: FIGURE_POINTS.length }); };

  async function save() {
    if (!merged) return;
    const ok = await saving.save(() => editRunAction(logId, { numbers: { ...numbers, figures: merged } }), "Figure saved.");
    if (ok) picture.stop();
  }

  return (
    <div className="grid gap-3">
      <Field label="Where in the run is this picture?" htmlFor={`${id}-spot`}>
        <Select id={`${id}-spot`} value={spot} onChange={(e) => { setSpot(e.target.value); setDraft(EMPTY); picture.stop(); }}>
          {spots.map((s) => <option key={s} value={s}>{spotName(s, turnWord)}</option>)}
        </Select>
      </Field>
      <p className="text-[14px] text-muted">Keep the video on one moment while you place points. Tapping at another moment starts over.</p>
      {saved && <div><Button size="sm" onClick={() => open(saved)}>Show the saved figure</Button></div>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={picture.picking ? "secondary" : "primary"} aria-pressed={picture.picking}
          onClick={() => (picture.picking ? picture.stop() : place())}>{picture.picking ? "Stop placing" : "Place points"}</Button>
        <Button size="sm" disabled={!current} onClick={() => setDraft((d) => ({ ...d, next: d.next + 1 }))}>Skip this one</Button>
        <Button size="sm" variant="ghost" disabled={!draft.next} onClick={back}>Back one</Button>
        <Button size="sm" variant="ghost" disabled={!draft.next} onClick={() => setDraft(EMPTY)}>Start over</Button>
      </div>
      <p aria-live="polite" className="rounded-[12px] border border-line bg-side px-3 py-2">
        {current ? `Next: ${FIGURE_NAMES[current]}. ${picture.picking ? "Tap it on the picture." : "Press Place points, or skip it."}` : "All points are done."}
        {placed.length > 0 && ` ${placed.length} placed on the picture at ${clock(draft.at_ms)}.`}
      </p>
      {!merged && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">A run holds {MAX_FIGURES} figures. Pick a spot that already has one to replace it.</p>}
      <div><Button size="sm" variant="primary" disabled={saving.busy || !placed.length || !merged} onClick={() => void save()}>Save the figure</Button></div>
      <SaveNote busy={saving.busy} error={saving.error} done={saving.done} />
      {picture.layer && onPicture && placed.length > 0 && createPortal(<Marks aspect={picture.aspect} points={placed} lines={lines} />, picture.layer)}
    </div>
  );
}
