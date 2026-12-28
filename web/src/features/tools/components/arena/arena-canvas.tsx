"use client";
import { useEffect, useRef, useState } from "react";
import { clampEl, elName, round1, type ArenaEl, type Layout } from "../../domain/arena";
import { ArenaGround, ElLabels, ElShape, Legs, viewBoxOf, viewBoxText } from "./arena-svg";
import type { Change } from "./use-layout-history";

/** A finger needs 44px: the part of an item that can be grabbed is at least this many screen pixels from its middle. */
const GRAB_PX = 22;
const GRAB = { share: 0.035, ring: 0.006 };
const KEY_STEP = { ft: { small: 1, big: 10 }, m: { small: 0.5, big: 5 } };
const TURN_STEP = 15;
const ARROWS: Record<string, { x: number; y: number }> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

type Props = {
  layout: Layout; change: Change; endStep: () => void; selected: string | null; onSelect: (id: string | null) => void;
  onRemove: (id: string) => void; showLegs: boolean; itemId: (id: string) => string;
};

/** How many screen pixels one foot or metre of the drawing takes, so items stay big enough to grab. */
function useScale(box: { w: number; h: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return { ref, scale: Math.min(size.w / box.w, size.h / box.h) };
}

export function ArenaCanvas({ layout: l, change, endStep, selected, onSelect, onRemove, showLegs, itemId }: Props) {
  const box = viewBoxOf(l);
  const { ref: svg, scale } = useScale(box);
  const drag = useRef<{ id: string; dx: number; dy: number; tag: string } | null>(null);
  const drags = useRef(0);
  const u = l.unit;
  const long = Math.max(l.width, l.length);
  const grab = Math.max(long * GRAB.share, scale > 0 ? GRAB_PX / scale : 0);

  // A finger on an item moves the item; a finger anywhere else scrolls the page.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const hold = (ev: TouchEvent) => { if ((ev.target as Element).closest("[data-item]")) ev.preventDefault(); };
    el.addEventListener("touchstart", hold, { passive: false });
    return () => el.removeEventListener("touchstart", hold);
  }, [svg]);

  const toArena = (x: number, y: number) => {
    const m = svg.current?.getScreenCTM();
    return m ? new DOMPoint(x, y).matrixTransform(m.inverse()) : null;
  };
  const setEl = (id: string, fn: (e: ArenaEl) => ArenaEl, tag?: string) =>
    change((x) => ({ ...x, elements: x.elements.map((e) => (e.id === id ? clampEl(fn(e), x) : e)) }), tag);
  const stop = () => { if (drag.current) { drag.current = null; endStep(); } };

  const onKey = (ev: React.KeyboardEvent, el: ArenaEl) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const arrow = ARROWS[ev.key];
    if (arrow) {
      const by = KEY_STEP[u][ev.shiftKey ? "big" : "small"];
      setEl(el.id, (x) => ({ ...x, x: x.x + arrow.x * by, y: x.y + arrow.y * by }));
      onSelect(el.id);
    } else if (ev.key === "r" || ev.key === "R") setEl(el.id, (x) => ({ ...x, rot: x.rot + (ev.shiftKey ? -TURN_STEP : TURN_STEP) }));
    else if (ev.key === "Delete" || ev.key === "Backspace") onRemove(el.id);
    else if (ev.key === "Enter" || ev.key === " ") onSelect(selected === el.id ? null : el.id);
    else if (ev.key === "Escape") onSelect(null);
    else return;
    ev.preventDefault();
  };

  return (
    <svg ref={svg} viewBox={viewBoxText(box)} className="mx-auto max-h-[75dvh] w-full select-none" role="group"
      aria-label={`Arena ${round1(l.width)} by ${round1(l.length)} ${u}. Tab to an item, then use the arrow keys to move it (Shift for bigger steps), R to turn it, Delete to remove it.`}
      onPointerMove={(ev) => {
        const d = drag.current, p = d && toArena(ev.clientX, ev.clientY);
        if (d && p) setEl(d.id, (x) => ({ ...x, x: p.x - d.dx, y: p.y - d.dy }), d.tag);
      }}
      onPointerUp={stop} onPointerCancel={stop}
      onPointerDown={(ev) => { if (!(ev.target as Element).closest("[data-item]")) onSelect(null); }}>
      <ArenaGround layout={l} />
      {showLegs && <Legs layout={l} />}
      {l.elements.map((e) => (
        <g key={e.id} id={itemId(e.id)} data-item tabIndex={0} role="button" aria-pressed={selected === e.id}
          aria-label={`${elName(l.elements, e.id)}, ${round1(e.x)} ${u} across, ${round1(e.y)} ${u} down${e.rot ? `, turned ${e.rot} degrees` : ""}`}
          transform={`translate(${e.x} ${e.y}) rotate(${e.rot})`} className="cursor-grab outline-none [&:focus-visible>.ring]:opacity-100"
          onKeyDown={(ev) => onKey(ev, e)}
          onFocus={() => onSelect(e.id)}
          onPointerDown={(ev) => {
            onSelect(e.id);
            const p = toArena(ev.clientX, ev.clientY);
            if (!p) return;
            ev.currentTarget.setPointerCapture(ev.pointerId);
            drag.current = { id: e.id, dx: p.x - e.x, dy: p.y - e.y, tag: `drag-${++drags.current}` };
          }}>
          <circle className="ring" r={grab} fill="none" stroke="#095751" strokeWidth={long * GRAB.ring} opacity={selected === e.id ? 1 : 0} />
          <circle r={grab} fill="transparent" />
          <ElShape e={e} layout={l} selected={selected === e.id} />
        </g>
      ))}
      <ElLabels layout={l} />
    </svg>
  );
}
