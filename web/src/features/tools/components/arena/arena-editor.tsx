"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { deleteLayoutAction, saveLayoutAction, type ActionResult } from "../../actions/arena-actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Button, ButtonLink, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import {
  checkBarrels, clampEl, cloverleaf, CLOVERLEAF_DEFAULTS_FT, convertLayout, EL_NAMES, EL_TYPES, legs, M_PER_FT, newId, numbers, round1,
  type ArenaEl, type ElType, type Layout,
} from "../../domain/arena";
import { ArenaGround, ElLabel, ElShape, Legs, markScale } from "./arena-svg";
import { Note } from "@/components/riding/dialog";

import { need } from "@core/data/need";
type Props = { id: string; initial: Layout };

export function ArenaEditor({ id, initial }: Props) {
  const router = useRouter();
  const [l, setL] = useState<Layout>(initial);
  const [sel, setSel] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState<ActionResult | null>(null);
  const [saving, startSave] = useTransition();
  const [showLegs, setShowLegs] = useState(true);
  const [delArmed, setDelArmed] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const uid = useId();
  const [live, setLive] = useState("");

  const update = useCallback((fn: (x: Layout) => Layout) => { setL((x) => fn(x)); setDirty(true); }, []);
  const setEl = (eid: string, fn: (e: ArenaEl) => ArenaEl) => update((x) => ({ ...x, elements: x.elements.map((e) => (e.id === eid ? clampEl(fn(e), x) : e)) }));
  const no = numbers(l.elements);
  const nameOf = (e: ArenaEl) => `${EL_NAMES[e.type]} ${no[l.elements.indexOf(e)]}`;

  const save = useCallback(() => startSave(async () => {
    const r = await saveLayoutAction(id, l);
    setNote(r);
    if (r.ok) setDirty(false);
  }), [id, l]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } };
    const onLeave = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onLeave); };
  }, [save, dirty]);

  const toArena = (cx: number, cy: number) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const add = (type: ElType) => {
    const e: ArenaEl = clampEl({ id: newId(), type, x: l.width / 2, y: l.length / 2, rot: 0 }, l);
    update((x) => ({ ...x, elements: [...x.elements, e] }));
    setSel(e.id);
    setLive(`${EL_NAMES[type]} added in the middle. Drag it, or use the arrow keys.`);
    requestAnimationFrame(() => document.getElementById(`${uid}-${e.id}`)?.focus());
  };
  const remove = (eid: string) => {
    const e = l.elements.find((x) => x.id === eid);
    update((x) => ({ ...x, elements: x.elements.filter((y) => y.id !== eid) }));
    setSel(null);
    if (e) setLive(`${nameOf(e)} removed.`);
  };
  const reorder = (eid: string, dir: -1 | 1) => update((x) => {
    const i = x.elements.findIndex((e) => e.id === eid), j = i + dir;
    if (i < 0 || j < 0 || j >= x.elements.length) return x;
    const els = [...x.elements];
    const a = els[i], b = els[j];
    if (!a || !b) return x;
    els[i] = b; els[j] = a;
    return { ...x, elements: els };
  });

  const onKeyEl = (e: React.KeyboardEvent, el: ArenaEl) => {
    const step = (e.shiftKey ? 10 : 1) * (l.unit === "m" ? 0.5 : 1);
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      setEl(el.id, (x) => ({ ...x, x: x.x + need(moves[e.key], "moves[e.key]")[0], y: x.y + need(moves[e.key], "moves[e.key]")[1] }));
      setSel(el.id);
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      setEl(el.id, (x) => ({ ...x, rot: x.rot + (e.shiftKey ? -15 : 15) }));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(el.id);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSel(sel === el.id ? null : el.id);
    } else if (e.key === "Escape") setSel(null);
  };

  const selected = l.elements.find((e) => e.id === sel) ?? null;
  const ls = legs(l);
  const warnings = l.kind === "barrels" ? checkBarrels(l) : [];
  const W = l.width, L = l.length, pad = Math.max(W, L) * 0.06;
  const u = l.unit;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid content-start gap-3">
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Add to the arena">
          {EL_TYPES.map((t) => <Button key={t} size="sm" icon="plus" onClick={() => add(t)}>{EL_NAMES[t].replace(" (wide jump)", "").replace("/finish line", "")}</Button>)}
        </div>
        <div className="rounded-[16px] border border-line bg-card p-2 md:p-3">
          <svg ref={svg} viewBox={`${-pad} ${-pad} ${W + pad * 2} ${L + pad * 2}`} className="mx-auto max-h-[75dvh] w-full touch-none select-none"
            role="group" aria-label={`Arena ${round1(W)} by ${round1(L)} ${u}. Tab to an item, then use the arrow keys to move it (Shift for bigger steps), R to turn it, Delete to remove it.`}
            onPointerMove={(ev) => {
              const d = drag.current;
              if (!d) return;
              const p = toArena(ev.clientX, ev.clientY);
              setEl(d.id, (x) => ({ ...x, x: p.x - d.dx, y: p.y - d.dy }));
            }}
            onPointerUp={() => { drag.current = null; }}
            onPointerLeave={() => { drag.current = null; }}
            onPointerDown={(ev) => { if (ev.target === svg.current) setSel(null); }}>
            <ArenaGround layout={l} />
            {showLegs && <Legs layout={l} />}
            {l.elements.map((e) => (
              <g key={e.id} id={`${uid}-${e.id}`} tabIndex={0} role="button" aria-pressed={sel === e.id}
                aria-label={`${nameOf(e)}, ${round1(e.x)} ${u} across, ${round1(e.y)} ${u} down${e.rot ? `, turned ${e.rot} degrees` : ""}`}
                transform={`translate(${e.x} ${e.y}) rotate(${e.rot})`} className="cursor-grab outline-none [&:focus-visible>.ring]:opacity-100"
                onKeyDown={(ev) => onKeyEl(ev, e)}
                onFocus={() => setSel(e.id)}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  (ev.currentTarget as Element).setPointerCapture?.(ev.pointerId);
                  const p = toArena(ev.clientX, ev.clientY);
                  drag.current = { id: e.id, dx: p.x - e.x, dy: p.y - e.y };
                  setSel(e.id);
                }}
                onPointerMove={(ev) => {
                  const d = drag.current;
                  if (!d || d.id !== e.id) return;
                  const p = toArena(ev.clientX, ev.clientY);
                  setEl(d.id, (x) => ({ ...x, x: p.x - d.dx, y: p.y - d.dy }));
                }}
                onPointerUp={() => { drag.current = null; }}>
                <circle className="ring" r={Math.max(W, L) * 0.04} fill="none" stroke="#095751" strokeWidth={Math.max(W, L) * 0.006} opacity={sel === e.id ? 1 : 0} />
                <circle r={Math.max(W, L) * 0.035} fill="transparent" />
                <ElShape e={e} unit={u} selected={sel === e.id} vis={markScale(l)} />
              </g>
            ))}
            {l.elements.map((e, i) => <ElLabel key={e.id} e={e} text={no[i] ?? ""} layout={l} />)}
          </svg>
        </div>
        <p className="sr-only" aria-live="polite">{live}</p>
        <p className="text-[14.5px] text-muted">Drag items with a finger or mouse. With a keyboard: Tab to an item, arrows move it {u === "m" ? "0.5 m" : "1 ft"} (Shift: {u === "m" ? "5 m" : "10 ft"}), R turns it, Delete removes it.</p>
      </div>

      <div className="grid content-start gap-4">
        <section aria-label="Layout" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <Field label="Name" htmlFor={`${uid}-name`}><TextInput id={`${uid}-name`} value={l.name} maxLength={80} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} /></Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label={`Width (${u})`} htmlFor={`${uid}-w`}><NumIn id={`${uid}-w`} value={l.width} min={10} max={2000} onChange={(v) => update((x) => ({ ...x, width: v, elements: x.elements.map((e) => clampEl(e, { width: v, length: x.length })) }))} /></Field>
            <Field label={`Length (${u})`} htmlFor={`${uid}-l`}><NumIn id={`${uid}-l`} value={l.length} min={10} max={2000} onChange={(v) => update((x) => ({ ...x, length: v, elements: x.elements.map((e) => clampEl(e, { width: x.width, length: v })) }))} /></Field>
            <Field label={`Stride (${u})`} htmlFor={`${uid}-s`}><NumIn id={`${uid}-s`} value={l.stride} min={1} max={50} step={0.1} onChange={(v) => update((x) => ({ ...x, stride: v }))} /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Field label="Units" htmlFor={`${uid}-u`} className="min-w-36 flex-1">
              <Select id={`${uid}-u`} value={u} onChange={(e) => update((x) => convertLayout(x, e.target.value as Layout["unit"]))}>
                <option value="ft">Feet</option><option value="m">Metres</option>
              </Select>
            </Field>
            <label className="mt-6 inline-flex min-h-12 items-center gap-2 font-semibold">
              <input type="checkbox" checked={showLegs} onChange={(e) => setShowLegs(e.target.checked)} className="h-5 w-5 accent-[#095751]" />Show distances
            </label>
          </div>
        </section>

        {l.kind === "barrels" && <BarrelForm layout={l} onApply={(nl) => update(() => nl)} />}

        {warnings.length > 0 && (
          <ul role="status" className="grid gap-1 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]">
            {warnings.map((w) => <li key={w} className="flex items-start gap-2"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{w}</li>)}
          </ul>
        )}

        {selected && (
          <section aria-label="Selected item" className="grid gap-3 rounded-[16px] border border-teal bg-teal-soft p-4">
            <h2 className="text-[17px]">{nameOf(selected)}</h2>
            <div className="grid grid-cols-3 gap-2">
              <Field label={`Across (${u})`} htmlFor={`${uid}-ex`}><NumIn id={`${uid}-ex`} value={selected.x} min={0} max={l.width} step={0.1} onChange={(v) => setEl(selected.id, (e) => ({ ...e, x: v }))} /></Field>
              <Field label={`Down (${u})`} htmlFor={`${uid}-ey`}><NumIn id={`${uid}-ey`} value={selected.y} min={0} max={l.length} step={0.1} onChange={(v) => setEl(selected.id, (e) => ({ ...e, y: v }))} /></Field>
              <Field label="Turn (°)" htmlFor={`${uid}-er`}><NumIn id={`${uid}-er`} value={selected.rot} min={0} max={359} onChange={(v) => setEl(selected.id, (e) => ({ ...e, rot: v }))} /></Field>
            </div>
            {selected.type !== "start" && (
              <Field label="Label (optional)" htmlFor={`${uid}-el`} hint="Replaces the number, for example 4a">
                <TextInput id={`${uid}-el`} maxLength={12} value={selected.label ?? ""} onChange={(ev) => setEl(selected.id, (e) => ({ ...e, label: ev.target.value || undefined }))} />
              </Field>
            )}
            <Button size="sm" variant="danger" icon="trash" onClick={() => remove(selected.id)} className="justify-self-start">Remove</Button>
          </section>
        )}

        <section aria-labelledby={`${uid}-legs`} className="rounded-[16px] border border-line bg-card p-4">
          <h2 id={`${uid}-legs`} className="mb-2 text-[17px]">Distances and strides</h2>
          {ls.length === 0 ? <p className="text-muted">Add two or more items to see the distance between them, in course order.</p> : (
            <table className="w-full text-[15px]">
              <thead><tr className="text-left text-muted"><th scope="col" className="py-1 font-semibold">From → to</th><th scope="col" className="py-1 text-right font-semibold">Distance</th><th scope="col" className="py-1 text-right font-semibold">Strides</th></tr></thead>
              <tbody>
                {ls.map((g, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="py-2">{g.fromNo} → {g.toNo}</td>
                    <td className="num py-2 text-right">{g.distance} {u}</td>
                    <td className="num py-2 text-right">{g.strides ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-[14px] text-muted">Strides use a {l.stride} {u} stride. Between two jumps, {u === "m" ? "3.7 m" : "12 ft"} is taken off first for take-off and landing.</p>
        </section>

        <section aria-labelledby={`${uid}-order`} className="rounded-[16px] border border-line bg-card p-4">
          <h2 id={`${uid}-order`} className="mb-2 text-[17px]">Course order</h2>
          {l.elements.length === 0 ? <p className="text-muted">Nothing in the arena yet. Use the buttons above the arena to add barrels, jumps, poles and cones.</p> : (
            <ol className="divide-y divide-line">
              {l.elements.map((e, i) => (
                <li key={e.id} className={cx("flex min-h-12 items-center gap-1", sel === e.id && "bg-teal-soft")}>
                  <button type="button" className="min-h-12 min-w-0 flex-1 truncate px-2 text-left font-semibold" onClick={() => { setSel(e.id); document.getElementById(`${uid}-${e.id}`)?.focus(); }}>{no[i]}. {EL_NAMES[e.type]}</button>
                  <Button size="icon" variant="ghost" aria-label={`Move ${nameOf(e)} earlier`} disabled={i === 0} onClick={() => reorder(e.id, -1)}><Icon name="chevronDown" className="rotate-180" /></Button>
                  <Button size="icon" variant="ghost" aria-label={`Move ${nameOf(e)} later`} disabled={i === l.elements.length - 1} onClick={() => reorder(e.id, 1)}><Icon name="chevronDown" /></Button>
                  <Button size="icon" variant="ghost" aria-label={`Remove ${nameOf(e)}`} onClick={() => remove(e.id)}><Icon name="trash" /></Button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="sticky bottom-0 z-10 grid gap-2 border-t border-line bg-main py-3 md:static md:border-0 md:bg-transparent md:py-0">
          <Note r={note} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon="check" onClick={save} disabled={saving} className="max-md:flex-1">{saving ? "Saving..." : dirty ? "Save" : "Saved"}</Button>
            <ButtonLink href={`/arena/${id}/print`} icon="file" className="max-md:flex-1" onClick={(e) => { if (dirty) { e.preventDefault(); setNote({ ok: false, message: "Save first, then print." }); } }}>Print</ButtonLink>
            <Button variant="danger" icon="trash" onClick={() => {
              if (!delArmed) return setDelArmed(true);
              startSave(async () => { const r = await deleteLayoutAction(id); if (r.ok) { setDirty(false); router.push("/arena"); } else setNote(r); });
            }}>{delArmed ? "Tap again to delete" : "Delete"}</Button>
          </div>
          {dirty && <p className="text-[14.5px] text-muted">Unsaved changes. Ctrl+S or Cmd+S also saves.</p>}
          <p><Link href="/arena">All layouts</Link></p>
        </div>
      </div>
    </div>
  );
}

function NumIn({ id, value, onChange, min, max, step = 1 }: { id: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setText(String(value)); }
  return (
    <TextInput id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={text}
      onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max) { setLast(n); onChange(n); } }} />
  );
}

/** Barrel pattern distances: change any and put the barrels back in a standard cloverleaf with them. */
function BarrelForm({ layout, onApply }: { layout: Layout; onApply: (l: Layout) => void }) {
  const id = useId();
  const k = layout.unit === "m" ? M_PER_FT : 1;
  const u = layout.unit;
  const els = layout.elements;
  const start = els.find((e) => e.type === "start");
  const bs = els.filter((e) => e.type === "barrel");
  const d = (a?: ArenaEl, b?: ArenaEl) => (a && b ? round1(Math.hypot(a.x - b.x, a.y - b.y)) : null);
  const guess = {
    startToFirst: start && bs[0] ? round1(Math.abs(start.y - bs[0].y)) : round1(CLOVERLEAF_DEFAULTS_FT.startToFirst * k),
    firstToSecond: d(bs[0], bs[1]) ?? round1(CLOVERLEAF_DEFAULTS_FT.firstToSecond * k),
    toThird: d(bs[0], bs[2]) ?? round1(CLOVERLEAF_DEFAULTS_FT.toThird * k),
    startFromFence: start ? round1(layout.length - start.y) : round1(CLOVERLEAF_DEFAULTS_FT.startFromFence * k),
  };
  const [v, setV] = useState(guess);
  const fields: [keyof typeof guess, string][] = [["startToFirst", "Start line to barrels 1 and 2"], ["firstToSecond", "Barrel 1 to barrel 2"], ["toThird", "Barrels 1 and 2 to barrel 3"], ["startFromFence", "Start line from the end fence"]];
  return (
    <details className="group rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold">Cloverleaf distances<Icon name="chevronDown" size={18} className="ml-auto group-open:rotate-180" /></summary>
      <form className="grid gap-3 border-t border-line p-4" onSubmit={(e) => {
        e.preventDefault();
        const t = cloverleaf({ unit: u, width: layout.width, length: layout.length, ...v });
        const others = els.filter((x) => x.type !== "barrel" && x.type !== "start");
        onApply({ ...layout, elements: [...t.elements, ...others] });
      }}>
        <div className="grid grid-cols-2 gap-2">
          {fields.map(([key, label]) => (
            <Field key={key} label={`${label} (${u})`} htmlFor={`${id}-${key}`}>
              <TextInput id={`${id}-${key}`} type="number" inputMode="decimal" min={1} max={1000} step={0.1} value={v[key]} onChange={(e) => setV({ ...v, [key]: Number(e.target.value) })} />
            </Field>
          ))}
        </div>
        <p className="text-[14px] text-muted">The standard pattern is 60, 90 and 105 {u === "m" ? "feet (18.3, 27.4 and 32 m)" : "feet"}. Use smaller numbers for a small arena; check your association&apos;s rules for shows.</p>
        <Button type="submit" size="sm" className="justify-self-start">Put the barrels at these distances</Button>
      </form>
    </details>
  );
}
