"use client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { deleteDesignAction, saveDesignAction } from "@/app/(app)/tools/actions";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { ITEM_TYPES, distanceM, type ArenaItem, type Design, type ItemType } from "@/lib/tools/arena";
import { formatLength, ftToM, lengthUnit, mToFt, num, type Units } from "@/lib/units-system";
import { PrintStyles } from "./print-styles";
import { useToolAction } from "./use-tool-action";

import { need } from "@core/data/need";
// Arena and course designer. Tap a tool to add it, drag to move (or use the arrow keys), rotate and delete.
// Measure mode shows the distance between any two items in the member's units.

const typeLabel = (t: ItemType) => ITEM_TYPES.find((x) => x.t === t)?.label ?? t;

function ItemShape({ it, k }: { it: ArenaItem; k: number }) {
  const label = it.label ?? "";
  switch (it.t) {
    case "barrel":
      return <><circle r={0.9 * k} fill="#F2C14E" stroke="#14201F" strokeWidth={0.12 * k} />{label && <text y={0.35 * k} fontSize={1 * k} textAnchor="middle" fontWeight={700} fill="#14201F">{label}</text>}</>;
    case "cone":
      return <><polygon points={`0,${-1 * k} ${0.85 * k},${0.7 * k} ${-0.85 * k},${0.7 * k}`} fill="#E07A2E" stroke="#14201F" strokeWidth={0.1 * k} />{label && <text y={2 * k} fontSize={0.9 * k} textAnchor="middle" fontWeight={700} fill="#14201F">{label}</text>}</>;
    case "jump":
      return <><rect x={-1.85 * k} y={-0.3 * k} width={3.7 * k} height={0.6 * k} fill="#FFFFFF" stroke="#095751" strokeWidth={0.18 * k} /><rect x={-2.3 * k} y={-0.55 * k} width={0.45 * k} height={1.1 * k} fill="#095751" /><rect x={1.85 * k} y={-0.55 * k} width={0.45 * k} height={1.1 * k} fill="#095751" />{label && <text y={1.6 * k} fontSize={0.9 * k} textAnchor="middle" fontWeight={700} fill="#14201F">{label}</text>}</>;
    case "pole":
      return <rect x={-1.5 * k} y={-0.18 * k} width={3 * k} height={0.36 * k} fill="#8A5A2B" stroke="#14201F" strokeWidth={0.06 * k} />;
    case "letter":
      return <><rect x={-0.9 * k} y={-0.9 * k} width={1.8 * k} height={1.8 * k} fill="#FFFFFF" stroke="#14201F" strokeWidth={0.1 * k} /><text y={0.45 * k} fontSize={1.3 * k} textAnchor="middle" fontWeight={700} fill="#14201F">{label || "?"}</text></>;
    case "marker":
      return <><circle r={0.45 * k} fill="#14201F" />{label && <text y={-0.8 * k} fontSize={1 * k} textAnchor="middle" fontWeight={700} fill="#14201F">{label}</text>}</>;
    case "line":
      return <><line x1={-4 * k} x2={4 * k} stroke="#A12A1D" strokeWidth={0.2 * k} strokeDasharray={`${0.6 * k} ${0.4 * k}`} />{label && <text y={-0.5 * k} fontSize={0.9 * k} textAnchor="middle" fontWeight={700} fill="#A12A1D">{label}</text>}</>;
  }
}

export function ArenaEditor({ initial, id: designId, units }: { initial: Design; id: string | null; units: Units }) {
  const router = useRouter();
  const uid = useId();
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState(initial.kind);
  const [w, setW] = useState(initial.widthM);
  const [l, setL] = useState(initial.lengthM);
  const [items, setItems] = useState<ArenaItem[]>(initial.items);
  const [sel, setSel] = useState<number | null>(null);
  const [measure, setMeasure] = useState(false);
  const [picks, setPicks] = useState<number[]>([]);
  const [dirty, setDirty] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; moved: boolean } | null>(null);
  const [result, action, pending] = useToolAction(saveDesignAction, (r) => {
    setDirty(false);
    if (!designId && r.id) router.replace(`/tools/arena/${r.id}`);
    else router.refresh();
  });

  const metric = units === "metric";
  const toShow = (m: number) => (metric ? Math.round(m * 10) / 10 : Math.round(mToFt(m)));
  const fromShow = (v: number) => (metric ? v : ftToM(v));
  const k = Math.max(1, Math.max(w, l) / 50); // item size grows with big arenas so they stay tappable
  const pad = 3 * k;
  const tx = (x: number) => x * w;
  const ty = (y: number) => (1 - y) * l; // the entry (y = 0) is at the bottom

  const change = (next: ArenaItem[]) => { setItems(next); setDirty(true); };
  const update = (i: number, patch: Partial<ArenaItem>) => change(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const clamp = (v: number) => Math.min(1, Math.max(0, v));

  function add(t: ItemType) {
    const count = items.filter((x) => x.t === t).length;
    const label = t === "barrel" || t === "cone" || t === "jump" ? String(count + 1) : t === "letter" ? "A" : t === "line" ? "Start" : "";
    const it: ArenaItem = { t, x: 0.5, y: 0.5, r: 0, ...(label ? { label } : {}) };
    change([...items, it]);
    setSel(items.length);
    setMeasure(false);
  }
  function remove(i: number) {
    change(items.filter((_, j) => j !== i));
    setSel(null);
    setPicks([]);
  }

  function svgPoint(e: PointerEvent) {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: clamp(p.x / w), y: clamp(1 - p.y / l) };
  }
  function onDown(e: PointerEvent<SVGGElement>, i: number) {
    e.preventDefault();
    if (measure) {
      setPicks((p) => (p.length >= 2 ? [i] : p.includes(i) ? p : [...p, i]));
      return;
    }
    setSel(i);
    drag.current = { i, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }
  function onMove(e: PointerEvent<SVGGElement>) {
    if (!drag.current) return;
    const p = svgPoint(e);
    if (!p) return;
    drag.current.moved = true;
    setItems((prev) => prev.map((it, j) => (j === drag.current!.i ? { ...it, x: Math.round(p.x * 10000) / 10000, y: Math.round(p.y * 10000) / 10000 } : it)));
    setDirty(true);
  }
  function onUp() { drag.current = null; }
  function onKey(e: KeyboardEvent<SVGGElement>, i: number) {
    const stepM = e.shiftKey ? 2 : 0.5;
    const it = need(items[i], "items[i]");
    const moves: Record<string, [number, number]> = { ArrowLeft: [-stepM / w, 0], ArrowRight: [stepM / w, 0], ArrowUp: [0, stepM / l], ArrowDown: [0, -stepM / l] };
    if (moves[e.key]) { e.preventDefault(); update(i, { x: clamp(it.x + need(moves[e.key], "moves[e.key]")[0]), y: clamp(it.y + need(moves[e.key], "moves[e.key]")[1]) }); }
    else if (e.key === "r" || e.key === "R") { e.preventDefault(); update(i, { r: (it.r + (e.shiftKey ? 345 : 15)) % 360 }); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(i); }
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (measure) setPicks((p) => (p.length >= 2 ? [i] : p.includes(i) ? p : [...p, i]));
      else setSel(i);
    }
  }

  const where = (it: ArenaItem) => `${formatLength(it.x * w, units, 0)} from the left, ${formatLength(it.y * l, units, 0)} from the entry end`;
  const measured = picks.length === 2 && items[(picks[0] ?? 0)] && items[(picks[1] ?? 0)] ? distanceM(need(items[(picks[0] ?? 0)], "items[(picks[0] ?? 0)]"), need(items[(picks[1] ?? 0)], "items[(picks[1] ?? 0)]"), w, l) : null;
  const s = sel !== null ? items[sel] : null;
  const gridStep = metric ? 10 : ftToM(25);

  return (
    <div className="grid gap-4">
      <PrintStyles />
      <form action={action} className="grid gap-4" onSubmit={() => setPicks([])}>
        {designId && <input type="hidden" name="id" value={designId} />}
        <input type="hidden" name="width_m" value={w} />
        <input type="hidden" name="length_m" value={l} />
        <input type="hidden" name="items" value={JSON.stringify(items)} />
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr_1fr]" data-noprint>
          <Field label="Name" htmlFor={`${uid}-t`}><TextInput id={`${uid}-t`} name="title" value={title} maxLength={120} required onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></Field>
          <Field label="Kind" htmlFor={`${uid}-k`}>
            <Select id={`${uid}-k`} name="kind" value={kind} onChange={(e) => { setKind(e.target.value as Design["kind"]); setDirty(true); }}>
              <option value="arena">Arena</option><option value="pattern">Pattern</option><option value="course">Jump course</option><option value="dressage">Dressage</option>
            </Select>
          </Field>
          <Field label={`Width (${lengthUnit(units)})`} htmlFor={`${uid}-w`}>
            <TextInput id={`${uid}-w`} type="number" inputMode="decimal" min={metric ? 5 : 16} max={metric ? 400 : 1312} step="any" defaultValue={toShow(w)}
              onBlur={(e) => { const v = fromShow(Number(e.target.value)); if (v >= 5 && v <= 400) { setW(Math.round(v * 100) / 100); setDirty(true); } else e.target.value = String(toShow(w)); }} />
          </Field>
          <Field label={`Length (${lengthUnit(units)})`} htmlFor={`${uid}-l`}>
            <TextInput id={`${uid}-l`} type="number" inputMode="decimal" min={metric ? 5 : 16} max={metric ? 400 : 1312} step="any" defaultValue={toShow(l)}
              onBlur={(e) => { const v = fromShow(Number(e.target.value)); if (v >= 5 && v <= 400) { setL(Math.round(v * 100) / 100); setDirty(true); } else e.target.value = String(toShow(l)); }} />
          </Field>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Add to the arena" data-noprint>
          {ITEM_TYPES.map((x) => (
            <button key={x.t} type="button" onClick={() => add(x.t)} className="inline-flex min-h-11 items-center gap-1 rounded-[12px] border-[1.5px] border-line bg-card px-3 text-[15px] font-semibold hover:bg-soft">
              <span aria-hidden="true">+</span> {x.label}
            </button>
          ))}
          <button type="button" aria-pressed={measure} onClick={() => { setMeasure(!measure); setPicks([]); setSel(null); }}
            className={cx("inline-flex min-h-11 items-center rounded-[12px] border-[1.5px] px-3 text-[15px] font-semibold", measure ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>
            Measure distance
          </button>
        </div>

        <div data-print className="grid gap-2">
          <h2 className="hidden print:block">{title} ({formatLength(w, units, 0)} × {formatLength(l, units, 0)})</h2>
          <div className="overflow-hidden rounded-[16px] border border-line bg-[#EFE6D2]">
            <svg ref={svgRef} viewBox={`${-pad} ${-pad} ${w + pad * 2} ${l + pad * 2}`} className="mx-auto block h-auto max-h-[70vh] w-full touch-none select-none" role="group" aria-label={`Arena ${formatLength(w, units, 0)} wide and ${formatLength(l, units, 0)} long, with ${items.length} items. Tab to an item; arrow keys move it, R rotates, Delete removes.`}
              onPointerDown={(e) => { if (e.target === e.currentTarget) { setSel(null); } }}>
              <rect x={0} y={0} width={w} height={l} fill="#E3D5B5" stroke="#14201F" strokeWidth={0.15 * k} />
              {Array.from({ length: Math.floor(w / gridStep) }, (_, i) => <line key={`gx${i}`} x1={(i + 1) * gridStep} x2={(i + 1) * gridStep} y1={0} y2={l} stroke="#C9B994" strokeWidth={0.05 * k} />)}
              {Array.from({ length: Math.floor(l / gridStep) }, (_, i) => <line key={`gy${i}`} y1={l - (i + 1) * gridStep} y2={l - (i + 1) * gridStep} x1={0} x2={w} stroke="#C9B994" strokeWidth={0.05 * k} />)}
              <text x={w / 2} y={l + pad * 0.75} fontSize={1.1 * k} textAnchor="middle" fill="#45504E">Entry end · grid every {metric ? "10 m" : "25 ft"}</text>
              {measured !== null && (
                <g>
                  <line x1={tx(need(items[(picks[0] ?? 0)], "items[(picks[0] ?? 0)]").x)} y1={ty(need(items[(picks[0] ?? 0)], "items[(picks[0] ?? 0)]").y)} x2={tx(need(items[(picks[1] ?? 0)], "items[(picks[1] ?? 0)]").x)} y2={ty(need(items[(picks[1] ?? 0)], "items[(picks[1] ?? 0)]").y)} stroke="#095751" strokeWidth={0.25 * k} strokeDasharray={`${0.8 * k} ${0.5 * k}`} />
                  <text x={(tx(need(items[(picks[0] ?? 0)], "items[(picks[0] ?? 0)]").x) + tx(need(items[(picks[1] ?? 0)], "items[(picks[1] ?? 0)]").x)) / 2} y={(ty(need(items[(picks[0] ?? 0)], "items[(picks[0] ?? 0)]").y) + ty(need(items[(picks[1] ?? 0)], "items[(picks[1] ?? 0)]").y)) / 2 - 0.8 * k} fontSize={1.4 * k} textAnchor="middle" fontWeight={700} fill="#08524C" stroke="#fff" strokeWidth={0.3 * k} paintOrder="stroke">{formatLength(measured, units, 1)}</text>
                </g>
              )}
              {items.map((it, i) => (
                <g key={i} transform={`translate(${tx(it.x)} ${ty(it.y)}) rotate(${it.r})`} tabIndex={0} role="button"
                  aria-label={`${typeLabel(it.t)}${it.label ? ` ${it.label}` : ""}, ${where(it)}${measure ? (picks.includes(i) ? ", picked for measuring" : ". Press Enter to pick for measuring") : ""}`}
                  aria-pressed={measure ? picks.includes(i) : sel === i}
                  data-testid={`arena-item-${i}`}
                  className="cursor-grab outline-none focus-visible:[&>circle:first-child]:stroke-[#095751]"
                  onPointerDown={(e) => onDown(e, i)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
                  onKeyDown={(e) => onKey(e, i)} onFocus={() => { if (!measure) setSel(i); }}>
                  <circle r={1.8 * k} fill="transparent" stroke={(measure ? picks.includes(i) : sel === i) ? "#095751" : "transparent"} strokeWidth={0.2 * k} strokeDasharray={`${0.5 * k} ${0.3 * k}`} />
                  <ItemShape it={it} k={k} />
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div role="status" aria-live="polite" className="rounded-[14px] border border-line bg-side px-4 py-3" data-testid="arena-status">
          {measure
            ? measured !== null
              ? <><span className="font-semibold">Distance: {formatLength(measured, units, 1)}</span> ({metric ? `${num(mToFt(measured), 1)} ft` : `${num(measured, 1)} m`}) between {typeLabel(need(items[(picks[0] ?? 0)], "items[(picks[0] ?? 0)]").t).toLowerCase()} {need(items[(picks[0] ?? 0)], "items[(picks[0] ?? 0)]").label ?? ""} and {typeLabel(need(items[(picks[1] ?? 0)], "items[(picks[1] ?? 0)]").t).toLowerCase()} {need(items[(picks[1] ?? 0)], "items[(picks[1] ?? 0)]").label ?? ""}, centre to centre.</>
              : `Tap ${picks.length ? "a second" : "two"} items to measure between them.`
            : s ? <>{typeLabel(s.t)}{s.label ? ` ${s.label}` : ""}: {where(s)}. Drag it, or use the arrow keys (hold Shift for bigger steps).</>
            : items.length ? "Tap an item to move, turn or delete it." : "Add barrels, cones, jumps or letters with the buttons above."}
        </div>

        {s && sel !== null && !measure && (
          <div className="flex flex-wrap items-end gap-2 rounded-[14px] border border-line bg-card p-3" data-noprint>
            <Field label="Label" htmlFor={`${uid}-lab`} className="w-28">
              <TextInput id={`${uid}-lab`} value={s.label ?? ""} maxLength={12} onChange={(e) => update(sel, { label: e.target.value })} />
            </Field>
            <Button size="sm" onClick={() => update(sel, { r: (s.r + 345) % 360 })}>Turn left 15°</Button>
            <Button size="sm" onClick={() => update(sel, { r: (s.r + 15) % 360 })}>Turn right 15°</Button>
            <Button size="sm" onClick={() => update(sel, { r: (s.r + 90) % 360 })}>Turn 90°</Button>
            <Button size="sm" variant="danger" icon="trash" onClick={() => remove(sel)}>Remove</Button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2" data-noprint>
          <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : designId ? "Save changes" : "Save design"}</Button>
          <Button onClick={() => window.print()} icon="file">Print</Button>
          {dirty && <span className="text-[15px] text-muted">Changes not saved yet.</span>}
        </div>
        <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
      </form>
      {designId && (
        <form action={deleteDesignAction} data-noprint>
          <input type="hidden" name="id" value={designId} /><input type="hidden" name="back" value="1" />
          <ConfirmButton label="Delete this design" confirmLabel="Tap again to delete it for good" className="min-h-11 text-[15px] font-semibold text-error underline" />
        </form>
      )}
    </div>
  );
}
