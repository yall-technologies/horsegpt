"use client";
import { Button } from "@core/ui";
import { EL_TYPES, type ElType } from "../../domain/arena";

const SHORT: Record<ElType, string> = { barrel: "Barrel", jump: "Jump", oxer: "Oxer", pole: "Ground pole", upright: "Bending pole", cone: "Cone", start: "Start line", letter: "Letter" };
type Props = { onAdd: (t: ElType) => void; full: boolean; undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };

export function ArenaToolbar({ onAdd, full, undo, redo, canUndo, canRedo }: Props) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={undo} disabled={!canUndo} aria-keyshortcuts="Control+Z Meta+Z">Undo</Button>
        <Button size="sm" onClick={redo} disabled={!canRedo} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">Redo</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Add to the arena">
        {EL_TYPES.map((t) => <Button key={t} size="sm" icon="plus" onClick={() => onAdd(t)} disabled={full}>{SHORT[t]}</Button>)}
      </div>
      {full && <p role="status">This arena has as many items as it can hold. Remove one to add another.</p>}
    </div>
  );
}
