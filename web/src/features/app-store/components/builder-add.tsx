"use client";
import { Button } from "@core/ui/button";
import type { Block } from "../domain/blocks";

export const PART_NAMES: Readonly<Record<Block["type"], string>> = {
  field: "A box to fill in", checklist: "A checklist", words: "Words to read", total: "A total", link: "A button to a screen", history: "Saved entries",
};
const ORDER = Object.keys(PART_NAMES) as Block["type"][];

export function BuilderAdd({ hasHistory, onAdd }: { hasHistory: boolean; onAdd: (type: Block["type"]) => void }) {
  return (
    <div role="group" aria-label="Add a part" className="grid gap-2">
      <p className="font-semibold">Add a part</p>
      <div className="flex flex-wrap gap-2">
        {ORDER.filter((t) => t !== "history" || !hasHistory).map((t) => <Button key={t} size="sm" icon="plus" onClick={() => onAdd(t)}>{PART_NAMES[t]}</Button>)}
      </div>
    </div>
  );
}
