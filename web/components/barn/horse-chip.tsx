"use client";
import { useId, useRef } from "react";
import { Button } from "@core/ui";
import { cx } from "@core/ui/cx";
import { PLACE_LABEL } from "@/lib/barn-shared";
import type { PlaceGeo } from "@/lib/barn-map";
import { Dialog } from "./kit";

export type MapHorse = { id: string; name: string };
export type Point = { x: number; y: number };

/** A finger that wobbles this far is still a tap. */
const SLOP_PX = 6;

/** A horse you can drag to another box. A tap or Enter asks where to move it instead. */
export function HorseChip({ horse, hint, onDrag, onDrop, onPick }: { horse: MapHorse; hint: string; onDrag: (at: Point | null) => void; onDrop: (at: Point) => void; onPick: () => void }) {
  const start = useRef<Point | null>(null);
  const dragged = useRef(false);
  const end = () => { start.current = null; onDrag(null); };
  return (
    <button type="button" data-chip={horse.id} data-no-translate aria-describedby={hint} aria-haspopup="dialog"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, y: e.clientY }; dragged.current = false; }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        if (!dragged.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) < SLOP_PX) return;
        dragged.current = true;
        onDrag({ x: e.clientX, y: e.clientY });
      }}
      onPointerUp={(e) => { const moved = start.current && dragged.current; end(); if (moved) onDrop({ x: e.clientX, y: e.clientY }); }}
      onPointerCancel={end}
      // detail 0 is the keyboard; a mouse or finger click right after a drag is not a tap.
      onClick={(e) => { if (e.detail === 0 || !dragged.current) onPick(); }}
      className="pointer-events-auto min-h-11 min-w-11 max-w-full cursor-grab touch-none select-none truncate rounded-[10px] border-[1.5px] border-teal bg-white px-2 text-[13px] font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal active:cursor-grabbing">
      {horse.name}
    </button>
  );
}

/** The same move without dragging: every place as a button. */
export function MoveList({ horse, from, places, onClose, onMove }: { horse: MapHorse | null; from: string | null; places: PlaceGeo[]; onClose: () => void; onMove: (place: string | null) => void }) {
  const id = useId();
  return (
    <Dialog open={horse !== null} onClose={onClose} title="Move horse">
      {horse && (
        <div className="grid gap-3">
          <p id={id} className="font-semibold long-text"><span>Move</span> <span data-no-translate>{horse.name}</span> <span>to</span></p>
          <ul aria-labelledby={id} className="grid gap-2">
            {places.map((p) => (
              <li key={p.id}>
                <Button className={cx("w-full", p.id === from && "border-teal")} disabled={p.id === from} onClick={() => onMove(p.id)}>
                  <span data-no-translate className="truncate">{p.name}</span>
                  <span className="text-muted">{p.id === from ? "Here now" : PLACE_LABEL[p.kind] ?? p.kind}</span>
                </Button>
              </li>
            ))}
            {from && <li><Button className="w-full" onClick={() => onMove(null)}>Not in a place</Button></li>}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
