"use client";
import { useRef, type PointerEvent, type ReactNode } from "react";
import { toPicture } from "../../domain/drawing";
import type { View } from "./controls";

/** A finger that moves less than this many pixels was a tap. */
const TAP_SLOP_PX = 8;
/** A tall video never fills more than this share of the screen, so the tools stay in reach. */
const TALLEST_VH = 55;
export type Phase = "down" | "move" | "up";

type Props = {
  aspect: number; view: View; children: ReactNode; clock: string;
  /** Set while drawing: drags go to the drawing and don't move the picture. */
  onDraw: ((phase: Phase, p: [number, number]) => void) | null;
  /** Set while a panel is waiting for a tap on the picture. */
  onTap: ((p: [number, number]) => void) | null;
  onPan: (x: number, y: number) => void;
};

/** The picture's frame: zooms, flips, moves, and turns touches into places on the picture. */
export function ZoomFrame({ aspect, view, children, clock, onDraw, onTap, onPan }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; moved: boolean; lastX: number; lastY: number } | null>(null);
  const at = (e: PointerEvent) => (stage.current ? toPicture(e.clientX, e.clientY, stage.current.getBoundingClientRect(), view.mirror) : null);

  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, moved: false, lastX: e.clientX, lastY: e.clientY };
    const p = at(e);
    if (onDraw && p) { e.preventDefault(); onDraw("down", p); }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const from = press.current;
    if (!from) return;
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > TAP_SLOP_PX) from.moved = true;
    const p = at(e);
    if (onDraw) { if (p) onDraw("move", p); }
    else if (view.zoom > 1) {
      const box = e.currentTarget.getBoundingClientRect();
      onPan((e.clientX - from.lastX) / box.width, (e.clientY - from.lastY) / box.height);
    }
    from.lastX = e.clientX;
    from.lastY = e.clientY;
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const from = press.current, p = at(e);
    press.current = null;
    if (!from || !p) return;
    if (onDraw) onDraw("up", p);
    else if (!from.moved && e.type === "pointerup") onTap?.(p);
  }

  const busy = Boolean(onDraw || onTap);
  return (
    <div className={`relative mx-auto w-full overflow-hidden rounded-[14px] bg-black ${busy || view.zoom > 1 ? "touch-none" : ""} ${busy ? "cursor-crosshair" : ""}`}
      style={{ aspectRatio: String(aspect), maxWidth: `calc(${TALLEST_VH}vh * ${aspect})` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={stage} className="absolute inset-0" style={{ transform: `translate(${view.pan.x * 100}%, ${view.pan.y * 100}%) scale(${view.mirror ? -view.zoom : view.zoom}, ${view.zoom})` }}>
        {children}
      </div>
      <p className="pointer-events-none absolute left-2 top-2 rounded-[8px] bg-card px-2 py-0.5 text-[15px] font-semibold tabular-nums text-ink">{clock}</p>
    </div>
  );
}
