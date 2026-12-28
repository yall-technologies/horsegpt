"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { HorsePick, type Horse } from "./horse-pick";

/** Who is being ridden, and a change of horse without stopping. Each horse's part is saved as its own ride. */
export function SwitchHorse({ horses, current, onSwitch }: { horses: Horse[]; current: string[]; onSwitch: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<string[]>([]);
  const names = current.map((id) => horses.find((h) => h.id === id)?.name).filter(Boolean).join(", ");
  return (
    <section aria-label="Horse" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[17px]"><span className="text-muted">Horse: </span><span className="font-semibold long-text">{names || "not picked yet"}</span></p>
        <Button aria-expanded={open} onClick={() => { setOpen(!open); setNext([]); }}>{open ? "Never mind" : "Switch horse"}</Button>
      </div>
      {open && (
        <>
          <HorsePick horses={horses} picked={next} onChange={setNext} legend="Who are you riding now?" />
          <Button variant="primary" disabled={!next.length} onClick={() => { onSwitch(next); setOpen(false); }}>Ride on</Button>
        </>
      )}
    </section>
  );
}
