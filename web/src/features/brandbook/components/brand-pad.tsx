"use client";
import { useRef, useState, type PointerEvent } from "react";
import { Button } from "@core/ui/button";
import { PAD } from "../config/limits";
import type { Point } from "../domain/types";
import { BrandMark } from "./brand-mark";

/** Draw a brand with a finger or a mouse. Posts the lines in a box called `name`. */
export function BrandPad({ name, start }: { name: string; start: Point[][] | null }) {
  const [lines, setLines] = useState<Point[][]>(start ?? []);
  const drawing = useRef(false);
  const at = (e: PointerEvent<HTMLDivElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect(), fit = (n: number, all: number) => Math.round(Math.min(1, Math.max(0, n / all)) * PAD.size);
    return [fit(e.clientX - box.left, box.width), fit(e.clientY - box.top, box.height)];
  };
  const full = lines.length >= PAD.strokes || lines.flat().length >= PAD.points;
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (full) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const p = at(e);
    setLines((all) => [...all, [p]]);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drawing.current || full) return;
    const p = at(e);
    setLines((all) => {
      const line = all.at(-1) ?? [], last = line.at(-1);
      return last && Math.hypot(p[0] - last[0], p[1] - last[1]) < PAD.step ? all : [...all.slice(0, -1), [...line, p]];
    });
  };
  const up = () => { drawing.current = false; };
  return (
    <div className="grid justify-items-start gap-2">
      <p className="font-semibold">Draw it (optional)</p>
      <input type="hidden" name={name} value={JSON.stringify(lines)} />
      <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="h-56 w-56 cursor-crosshair touch-none rounded-[12px] border border-line-strong bg-card text-ink">
        <BrandMark drawing={lines} className="pointer-events-none h-full w-full" />
      </div>
      <p className="text-[14.5px] text-muted">Use your finger or a mouse. If you can&apos;t draw it, fill in how it reads.</p>
      <div className="flex gap-2">
        <Button size="sm" disabled={!lines.length} onClick={() => setLines(lines.slice(0, -1))}>Undo the last line</Button>
        <Button size="sm" variant="ghost" disabled={!lines.length} onClick={() => setLines([])}>Clear</Button>
      </div>
      {full && <p role="status" className="font-semibold">That&apos;s as much as the box holds.</p>}
    </div>
  );
}
