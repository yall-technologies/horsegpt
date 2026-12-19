"use client";
import { useId } from "react";
import { useSubmit } from "./use-submit";
import { saveFootLogAction } from "@/app/(app)/health/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { FEET, footScore, type FootLog } from "@/lib/laminitis";
import { longDate } from "@/lib/care-dates";

import { need } from "@core/data/need";
// Daily check of the pulse at the ankle and the heat of the hoof, for each foot.
export function FootLogForm({ horseId, today }: { horseId: string; today: string }) {
  const { result, pending, onSubmit } = useSubmit((fd) => saveFootLogAction(null, fd));
  const id = useId();
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Log pulse and hoof heat">
      <input type="hidden" name="horse" value={horseId} />
      <p className="text-muted">Press two fingers on the inside of the ankle for the pulse, and lay the back of your hand on the hoof wall for heat. Do the same time each day.</p>
      <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {FEET.map((f) => (
          <fieldset key={f.key} className="grid gap-2 rounded-[12px] border border-line p-3">
            <legend className="px-1 font-semibold">{f.label}</legend>
            <Field label="Pulse" htmlFor={`${id}-p-${f.key}`}>
              <Select id={`${id}-p-${f.key}`} name={`pulse_${f.key}`} defaultValue=""><option value="">Not checked</option><option value="normal">Faint or hard to find (normal)</option><option value="strong">Easy to find, a bit strong</option><option value="bounding">Strong and pounding</option></Select>
            </Field>
            <Field label="Hoof heat" htmlFor={`${id}-h-${f.key}`}>
              <Select id={`${id}-h-${f.key}`} name={`heat_${f.key}`} defaultValue=""><option value="">Not checked</option><option value="normal">Cool, like the other feet</option><option value="warm">Warmer than the other feet</option><option value="hot">Hot</option></Select>
            </Field>
          </fieldset>
        ))}
      </div>
      <Field label="Note" htmlFor={`${id}-note`}><TextInput id={`${id}-note`} name="note" maxLength={300} autoComplete="off" /></Field>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save today's check"}</Button></div>
      <Note r={result} />
    </form>
  );
}

const COLORS: Record<string, string> = { lf: "#095751", rf: "#B4412F", lh: "#6A4C93", rh: "#8A6D1F" };
const DASH: Record<string, string | undefined> = { lf: undefined, rf: "8 4", lh: "2 4", rh: "10 3 2 3" };

/** Pulse plus heat for each foot over the days logged (0 = nothing, 4 = pounding and hot). One line per foot, told apart by dash pattern as well as color. */
export function FootChart({ logs }: { logs: { id: string; date: string; feet: FootLog }[] }) {
  const rows = [...logs].sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
  if (rows.length === 0) return null;
  const W = 340, H = 220, pad = { l: 34, r: 12, t: 12, b: 34 };
  const x = (i: number) => (rows.length === 1 ? pad.l + (W - pad.l - pad.r) / 2 : pad.l + (i / (rows.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / 4) * (H - pad.t - pad.b);
  const summary = `Pulse and hoof heat for each foot over ${rows.length} day${rows.length === 1 ? "" : "s"}, from ${longDate(need(rows[0], "rows[0]").date)} to ${longDate(need(rows[rows.length - 1], "rows[rows.length - 1]").date)}. Higher means stronger pulse or hotter hoof.`;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-auto w-full max-w-[560px]">
        <title>{summary}</title>
        <rect x={pad.l} y={y(1)} width={W - pad.l - pad.r} height={y(0) - y(1)} fill="#E6F2E8" stroke="#B9D8BF" />
        <text x={W - pad.r - 4} y={y(0) - 6} textAnchor="end" fontSize="16" fill="#1E6B34" fontWeight="600">Normal</text>
        {[0, 1, 2, 3, 4].map((v) => <g key={v}><line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#E8E1D4" strokeDasharray="3 4" /><text x={pad.l - 6} y={y(v) + 5} textAnchor="end" fontSize="16" fill="#5C5446">{v}</text></g>)}
        {FEET.map((f) => {
          const pts = rows.flatMap((r, i) => { const v = footScore(r.feet[f.key]); return v == null ? [] : [{ x: x(i), y: y(v), id: `${f.key}${r.id}` }]; });
          return (
            <g key={f.key}>
              {pts.length > 1 && <path d={pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} fill="none" stroke={COLORS[f.key]} strokeWidth="2.5" strokeDasharray={DASH[f.key]} />}
              {pts.map((p) => <circle key={p.id} cx={p.x} cy={p.y} r="4.5" fill="#fff" stroke={COLORS[f.key]} strokeWidth="2.5" />)}
            </g>
          );
        })}
        <text x={pad.l} y={H - 6} fontSize="16" fill="#5C5446">{need(rows[0], "rows[0]").date.slice(5)}</text>
        {rows.length > 1 && <text x={W - pad.r} y={H - 6} textAnchor="end" fontSize="16" fill="#5C5446">{need(rows[rows.length - 1], "rows[rows.length - 1]").date.slice(5)}</text>}
      </svg>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1" aria-label="Which line is which foot">
        {FEET.map((f) => <li key={f.key} className="flex items-center gap-2"><svg width="34" height="10" aria-hidden="true"><line x1="0" x2="34" y1="5" y2="5" stroke={COLORS[f.key]} strokeWidth="3" strokeDasharray={DASH[f.key]} /></svg>{f.label}</li>)}
      </ul>
      <p className="mt-1 text-[14.5px] text-muted">0 is nothing unusual. 4 is a pounding pulse and a hot hoof. This scale is ours: pulse (0 to 2) plus heat (0 to 2).</p>
      <ul className="sr-only">{rows.map((r) => <li key={r.id}>{longDate(r.date)}: {FEET.map((f) => `${f.label} ${footScore(r.feet[f.key]) ?? "not checked"}`).join(", ")}</li>)}</ul>
    </figure>
  );
}
