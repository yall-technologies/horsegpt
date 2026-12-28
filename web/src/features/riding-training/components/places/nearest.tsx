"use client";
import { useState, type ReactNode } from "react";
import { Button } from "@core/ui/button";
import { haversine } from "../../domain/track-math";
import { getSpot } from "./position";

export type NearItem = { id: string; lat: number; lng: number; node: ReactNode };

/** A list shown newest first, or nearest first once the rider lets the phone say where it is. */
export function NearestList({ items, label, className }: { items: NearItem[]; label: string; className?: string }) {
  const [here, setHere] = useState<[number, number] | null>(null);
  const [message, setMessage] = useState("");
  const sorted = here ? [...items].sort((a, b) => haversine(here, [a.lng, a.lat]) - haversine(here, [b.lng, b.lat])) : items;
  const ask = async () => {
    try {
      const s = await getSpot();
      setHere([s.lng, s.lat]);
      setMessage("Nearest first.");
    } catch (e) { setMessage(`${(e as Error).message} Showing newest first.`); }
  };
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" icon="pin" onClick={ask}>Show nearest first</Button>
        <p role="status" aria-live="polite" className="text-muted">{message || "Newest first."}</p>
      </div>
      <ul className={className ?? "grid gap-3"} aria-label={label}>
        {sorted.map((i) => <li key={i.id}>{i.node}</li>)}
      </ul>
    </div>
  );
}
