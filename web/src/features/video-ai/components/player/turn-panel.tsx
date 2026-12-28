"use client";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { editRunAction } from "../../actions/edit-run";
import type { NPoint, RunNumbers, TurnNumbers } from "../../domain/run-types";
import { angleOf, entryDegrees, mergeTurn, pocketFeet } from "../../domain/turn-math";
import { Marks, SaveNote, useSave, type PictureTools } from "./panel-kit";
import { useTaps } from "./use-taps";

const TAPS = 3, MOST_STRIDES = 40;
type Kind = "pocket" | "entry" | "lean";
const MEASURES: Record<Kind, { button: string; steps: [string, string, string] }> = {
  pocket: { button: "Measure the pocket", steps: ["Tap the top of the barrel.", "Tap the bottom of the barrel.", "Tap the ground under the horse's middle."] },
  entry: { button: "Measure the entry angle", steps: ["Tap a spot on the ground the horse just came over.", "Tap the ground under the horse's middle.", "Tap the bottom of the barrel."] },
  lean: { button: "Measure the lean", steps: ["Tap the top of the rider's head.", "Tap the ground under the horse's middle.", "Tap a spot straight above that ground spot."] },
};
type Props = { logId: string; numbers: RunNumbers; turns: number; turnWord: string; picture: PictureTools };

/** Estimates for one turn, from taps on the paused picture and what the person counted. */
export function TurnPanel({ logId, numbers, turns, turnWord, picture }: Props) {
  const id = useId();
  const [turn, setTurn] = useState(1);
  const [typed, setTyped] = useState<{ strides?: string; lead?: string }>({});
  const taps = useTaps<Kind>(picture, TAPS);
  const saving = useSave();
  const saved = numbers.turns?.find((t) => t.turn === turn);
  const strides = typed.strides ?? String(saved?.strides ?? "");
  const lead = typed.lead ?? saved?.lead ?? "";

  const [a, b, c] = taps.points;
  const value = a && b && c && taps.kind
    ? taps.kind === "pocket" ? pocketFeet(a, b, c, picture.aspect) : taps.kind === "entry" ? entryDegrees(a, b, c, picture.aspect) : angleOf(a, b, c, picture.aspect)
    : null;
  const found: Partial<TurnNumbers> = value === null ? {} : taps.kind === "pocket" ? { pocket_ft: value } : taps.kind === "entry" ? { entry_deg: value } : { lean_deg: value };
  const count = Number(strides);
  const countOk = strides === "" || (Number.isInteger(count) && count >= 1 && count <= MOST_STRIDES);
  const next: TurnNumbers = { turn, ...found, ...(strides !== "" && countOk ? { strides: count } : {}), ...(lead === "left" || lead === "right" ? { lead } : {}) };
  const show = { ...saved, ...found };
  const lines: [NPoint, NPoint][] = a && b ? [[a, b], ...(c ? [[b, c] as [NPoint, NPoint]] : [])] : [];

  async function save() {
    const ok = await saving.save(() => editRunAction(logId, { numbers: { ...numbers, turns: mergeTurn(numbers.turns, next) } }), "Saved.");
    if (ok) picture.stop();
  }

  return (
    <div className="grid gap-3">
      <Field label={`Which ${turnWord.toLowerCase()}`} htmlFor={`${id}-turn`}>
        <Select id={`${id}-turn`} value={turn} onChange={(e) => { setTurn(Number(e.target.value)); setTyped({}); taps.reset(); picture.stop(); }}>
          {Array.from({ length: turns }, (_, i) => <option key={i + 1} value={i + 1}>{turnWord} {i + 1}</option>)}
        </Select>
      </Field>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(MEASURES) as Kind[]).map((k) => (
          <Button key={k} size="sm" variant={picture.picking && taps.kind === k ? "primary" : "secondary"} aria-pressed={picture.picking && taps.kind === k} onClick={() => taps.begin(k)}>{MEASURES[k].button}</Button>
        ))}
      </div>
      {picture.picking && taps.kind && (
        <p aria-live="polite" className="rounded-[12px] border border-line bg-side px-3 py-2">
          {MEASURES[taps.kind].steps[taps.points.length] ?? (value === null ? "Those taps were too close together. Press the button and try again." : "Got it. Press Save.")}
        </p>
      )}
      <dl className="grid gap-1 text-[15px]">
        <div><dt className="inline font-semibold">Pocket (estimate): </dt><dd className="inline">{show.pocket_ft === undefined ? "not measured" : `${show.pocket_ft} feet`}</dd></div>
        <div><dt className="inline font-semibold">Entry angle (estimate): </dt><dd className="inline">{show.entry_deg === undefined ? "not measured" : `${show.entry_deg} degrees`}</dd></div>
        <div><dt className="inline font-semibold">Lean (estimate): </dt><dd className="inline">{show.lean_deg === undefined ? "not measured" : `${show.lean_deg} degrees`}</dd></div>
      </dl>
      <p className="text-[14px] text-muted">An estimate from the picture. It is off when the horse isn&apos;t as far from the camera as the barrel.</p>
      <Field label="Strides in the turn" htmlFor={`${id}-strides`}>
        <TextInput id={`${id}-strides`} type="number" inputMode="numeric" min={1} max={MOST_STRIDES} value={strides} onChange={(e) => setTyped((t) => ({ ...t, strides: e.target.value }))} />
      </Field>
      <Field label="Lead" htmlFor={`${id}-lead`}>
        <Select id={`${id}-lead`} value={lead} onChange={(e) => setTyped((t) => ({ ...t, lead: e.target.value }))}>
          <option value="">Not noted</option>
          <option value="left">Left lead</option>
          <option value="right">Right lead</option>
        </Select>
      </Field>
      {!countOk && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">Strides is a whole number from 1 to {MOST_STRIDES}.</p>}
      <div><Button size="sm" variant="primary" disabled={saving.busy || !countOk || Object.keys(next).length === 1} onClick={() => void save()}>Save this turn</Button></div>
      <SaveNote busy={saving.busy} error={saving.error} done={saving.done} />
      {picture.layer && picture.picking && taps.points.length > 0 && createPortal(<Marks aspect={picture.aspect} points={taps.points} lines={lines} />, picture.layer)}
    </div>
  );
}
