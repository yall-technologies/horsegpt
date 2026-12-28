"use client";
import { Button } from "@core/ui/button";
import { DRAW_TOOLS, type DrawTool } from "../../domain/drawing";
import type { Sketch } from "./use-drawing";

const NAMES: Record<DrawTool, string> = { pen: "Pen", arrow: "Arrow", line: "Line", angle: "Angle", circle: "Circle" };
const HOW: Record<DrawTool, string> = {
  pen: "Drag on the picture to draw.", arrow: "Drag from the tail of the arrow to its point.", line: "Drag from one end to the other.",
  angle: "Tap three places: one side, the corner, the other side.", circle: "Drag from the middle out to the edge.",
};

export function DrawTools({ sketch, onStart }: { sketch: Sketch; onStart: () => void }) {
  if (!sketch.on) return <div><Button size="sm" icon="pencil" onClick={onStart}>Draw on this frame</Button></div>;
  return (
    <div className="grid gap-2">
      <div role="group" aria-label="Drawing tool" className="flex flex-wrap gap-2">
        {DRAW_TOOLS.map((t) => <Button key={t} size="sm" variant={sketch.tool === t ? "primary" : "secondary"} aria-pressed={sketch.tool === t} onClick={() => sketch.pick(t)}>{NAMES[t]}</Button>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={sketch.undo} disabled={!sketch.shown.length}>Undo</Button>
        <Button size="sm" variant="ghost" onClick={sketch.stop}>Stop drawing</Button>
      </div>
      <p aria-live="polite" className="text-[14px] text-muted">{HOW[sketch.tool]} {sketch.strokes.length ? `${sketch.strokes.length} drawn. Add your comment to keep it.` : ""}</p>
    </div>
  );
}
