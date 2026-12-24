"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useId, useRef, useState, useTransition } from "react";
import { addPinAction, deletePinAction } from "@/app/(app)/event/actions";
import { Button } from "@core/ui/button";
import { Field, Select, TextInput } from "@/components/care/fields";
import { PIN_KINDS, pinFromTap, pinLabel } from "@/lib/event-media";
import type { Pin } from "@/lib/data/events-extra";
import { Photo } from "@core/ui";

// Drop labelled pins on the venue map: pick what it marks, type a label, tap the map. The pin shows at once and is
// saved in the background; if saving fails it is taken off again with the reason. Keyboard: type the position instead.
export function MapEditor({ eventId, url, pins: start }: { eventId: string; url: string; pins: Pin[] }) {
  const [pins, setPins] = useState(start);
  const [kind, setKind] = useState<string>("ring");
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, start2] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  const drop = (x: number, y: number) => {
    const name = label.trim() || pinLabel(kind);
    const temp: Pin = { id: `tmp-${Date.now()}`, event_id: eventId, kind, label: name, x, y };
    setPins((p) => [...p, temp]);
    setMsg({ ok: true, text: `Adding ${name}…` });
    start2(async () => {
      let r: { ok: boolean; message: string; id?: string };
      try { r = await addPinAction(eventId, { kind, label: name, x, y }); } catch { r = { ok: false, message: "No signal. Try again." }; }
      setPins((p) => (r.ok ? p.map((q) => (q.id === temp.id ? { ...q, id: r.id ?? q.id } : q)) : p.filter((q) => q.id !== temp.id)));
      setMsg({ ok: r.ok, text: r.ok ? r.message : `Not saved. ${r.message}` });
      if (r.ok) setLabel("");
    });
  };
  const remove = (pin: Pin) => {
    setPins((p) => p.filter((q) => q.id !== pin.id));
    start2(async () => {
      let r: { ok: boolean; message: string };
      try { r = await deletePinAction(eventId, pin.id); } catch { r = { ok: false, message: "No signal. Try again." }; }
      if (!r.ok) setPins((p) => [...p, pin]);
      setMsg({ ok: r.ok, text: r.ok ? `Removed ${pin.label}.` : `Not removed. ${r.message}` });
    });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="What the pin marks" htmlFor={`${id}-k`}>
          <Select id={`${id}-k`} value={kind} onChange={(e) => setKind(e.target.value)}>
            {PIN_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </Select>
        </Field>
        <Field label="Label" hint="For example: Main arena, Barn B, North lot" htmlFor={`${id}-l`}>
          <TextInput id={`${id}-l`} value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} aria-describedby={`${id}-l-hint`} autoComplete="off" />
        </Field>
      </div>
      <p className="text-[15.5px]"><strong>Tap the map</strong> where the {pinLabel(kind).toLowerCase()} is.</p>
      <div ref={box} className="relative cursor-crosshair overflow-hidden rounded-[14px] border border-line bg-soft"
        onClick={(e) => {
          const r = box.current!.getBoundingClientRect();
          const p = pinFromTap(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
          if (p) drop(p.x, p.y);
        }}>
        <Photo src={url} alt="Venue map. Tap to drop a pin." className="block h-auto w-full select-none" draggable={false} />
        {pins.map((p, i) => (
          <span key={p.id} aria-hidden="true" style={{ left: `${p.x}%`, top: `${p.y}%` }}
            className="pointer-events-none absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-teal text-[14px] font-bold text-white shadow-[var(--shadow-pop)]">
            {i + 1}
          </span>
        ))}
      </div>
      <details className="rounded-[12px] border border-line bg-card px-4 py-2">
        <summary className="min-h-12 cursor-pointer content-center font-semibold">Place a pin without tapping</summary>
        <form className="flex flex-wrap items-end gap-3 pb-3" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          drop(Math.min(100, Math.max(0, Number(f.get("x")))), Math.min(100, Math.max(0, Number(f.get("y")))));
        }}>
          <Field label="Across (0 left, 100 right)" htmlFor={`${id}-x`}><TextInput id={`${id}-x`} name="x" type="number" min={0} max={100} defaultValue={50} required /></Field>
          <Field label="Down (0 top, 100 bottom)" htmlFor={`${id}-y`}><TextInput id={`${id}-y`} name="y" type="number" min={0} max={100} defaultValue={50} required /></Field>
          <Button type="submit" variant="secondary">Place pin</Button>
        </form>
      </details>
      <p role="status" aria-live="polite" className={msg ? (msg.ok ? "rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2" : "rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2") : "sr-only"}>
        {msg?.text ?? ""}
      </p>
      {pins.length > 0 && (
        <ol aria-label="Pins on this map" className="grid gap-2">
          {pins.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-1.5">
              <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal text-[13px] font-bold text-white">{i + 1}</span>
              <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{p.label}</span> <span className="text-muted">· {pinLabel(p.kind)}</span></span>
              <SureButton variant="ghost" size="sm" icon="trash" onClick={() => remove(p)} disabled={p.id.startsWith("tmp-")}>Remove<span className="sr-only"> {p.label}</span></SureButton>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
