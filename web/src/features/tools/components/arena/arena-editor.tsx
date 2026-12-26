"use client";
import { useEffect, useId, useState } from "react";
import { EL_NAMES, MOST, clampEl, elName, moveInCourse, newId, type ElType } from "../../domain/arena";
import type { SavedLayout } from "../../data/arena-layouts";
import { ArenaCanvas } from "./arena-canvas";
import { ArenaToolbar } from "./arena-toolbar";
import { BarrelCheck } from "./barrel-check";
import { CloverleafForm } from "./cloverleaf-form";
import { CourseOrder } from "./course-order";
import { LayoutSettings } from "./layout-settings";
import { LegsTable } from "./legs-table";
import { SaveBar } from "./save-bar";
import { SelectedItem } from "./selected-item";
import { useLayoutHistory } from "./use-layout-history";
import { useLayoutSaving } from "./use-layout-saving";

/** Boxes that keep their own undo for typing. */
const TYPED = "textarea, input:not([type=checkbox]):not([type=range])";

export function ArenaEditor({ saved }: { saved: SavedLayout }) {
  const { id, updatedAt, ...initial } = saved;
  const [first] = useState(initial);
  const { layout: l, change, undo, redo, endStep, canUndo, canRedo } = useLayoutHistory(first);
  const saving = useLayoutSaving(id, l, updatedAt);
  const [sel, setSel] = useState<string | null>(null);
  const [showLegs, setShowLegs] = useState(true);
  const [live, setLive] = useState("");
  const uid = useId();
  const itemId = (eid: string) => `${uid}-${eid}`;
  const focusItem = (eid: string) => { setSel(eid); requestAnimationFrame(() => document.getElementById(itemId(eid))?.focus()); };
  const { save } = saving;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s") { e.preventDefault(); save(); }
      else if (key === "z" && !(e.target as Element).closest?.(TYPED)) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, undo, redo]);

  const add = (type: ElType) => {
    const item = { id: newId(), type, x: l.width / 2, y: l.length / 2, rot: 0, ...(type === "letter" ? { label: "A" } : {}) };
    change((x) => ({ ...x, elements: [...x.elements, clampEl(item, x)] }));
    setLive(`${EL_NAMES[type]} added in the middle. Drag it, or use the arrow keys.`);
    focusItem(item.id);
  };
  const remove = (eid: string) => {
    setLive(`${elName(l.elements, eid)} removed. Undo brings it back.`);
    change((x) => ({ ...x, elements: x.elements.filter((e) => e.id !== eid) }));
    setSel(null);
  };
  const selected = l.elements.find((e) => e.id === sel) ?? null;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid content-start gap-3">
        <ArenaToolbar onAdd={add} full={l.elements.length >= MOST.elements} undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo} />
        <div className="rounded-[16px] border border-line bg-card p-2 md:p-3">
          <ArenaCanvas layout={l} change={change} endStep={endStep} selected={sel} onSelect={setSel} onRemove={remove} showLegs={showLegs} itemId={itemId} />
        </div>
        <p className="sr-only" aria-live="polite">{live}</p>
        <p className="text-[14.5px] text-muted">Drag items with a finger or mouse. With a keyboard: Tab to an item, the arrow keys move it, Shift moves it further, R turns it, Delete removes it.</p>
      </div>
      <div className="grid content-start gap-4">
        <LayoutSettings layout={l} change={change} endStep={endStep} showLegs={showLegs} onShowLegs={setShowLegs} />
        {selected && <SelectedItem layout={l} item={selected} change={change} endStep={endStep} onRemove={remove} />}
        {l.kind === "barrels" && <><BarrelCheck layout={l} /><CloverleafForm key={l.unit} layout={l} change={change} /></>}
        <LegsTable layout={l} />
        <CourseOrder layout={l} selected={sel} onSelect={focusItem} onRemove={remove}
          onMove={(eid, dir) => change((x) => ({ ...x, elements: moveInCourse(x.elements, eid, dir) }))} />
        <SaveBar id={id} saving={saving} />
      </div>
    </div>
  );
}
