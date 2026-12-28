"use client";
import { Button } from "@core/ui/button";
import type { Part } from "../domain/made-draft-model";
import type { FieldProblems } from "../domain/made-problems";
import { PART_NAMES } from "./builder-add";
import { BuilderPartBoxes } from "./builder-part-boxes";

/** One part of the app being made: its boxes, and buttons to move it or take it out. */
export function BuilderPart({ part, parts, bad, first, last, onChange, onMove, onRemove }: {
  part: Part; parts: readonly Part[]; bad: FieldProblems; first: boolean; last: boolean;
  onChange: (patch: Partial<Part>) => void; onMove: (by: -1 | 1) => void; onRemove: () => void;
}) {
  const said = part.label.trim() || PART_NAMES[part.type];
  return (
    <li data-part={part.type} className="grid grid-cols-1 gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex items-center gap-1">
        <h3 className="min-w-0 flex-1 text-[16px]">{PART_NAMES[part.type]}</h3>
        <Button variant="ghost" size="icon" icon="chevronDown" className="rotate-180" aria-label={`Move up: ${said}`} disabled={first} onClick={() => onMove(-1)} />
        <Button variant="ghost" size="icon" icon="chevronDown" aria-label={`Move down: ${said}`} disabled={last} onClick={() => onMove(1)} />
        <Button variant="ghost" size="icon" icon="trash" aria-label={`Take out: ${said}`} onClick={onRemove} />
      </div>
      <BuilderPartBoxes part={part} parts={parts} bad={bad} onChange={onChange} />
    </li>
  );
}
