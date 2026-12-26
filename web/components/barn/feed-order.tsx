"use client";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { cx } from "@core/ui/cx";
import { sortHorseRows } from "@/lib/barn-map";

const KEY = "barn-feed-order";
const CHOICES = [{ id: "stall", label: "By stall" }, { id: "name", label: "By name" }] as const;
type Order = (typeof CHOICES)[number]["id"];

const subscribe = () => () => {};
const remembered = (): string | null => { try { return window.localStorage.getItem(KEY); } catch { return null; } };

/** Puts the feed rows in the order you walk the barn, or by name. No choice is offered until a horse has a place. */
export function useFeedOrder<T extends { animalId: string; name: string }>(rows: T[], placeOf: Record<string, number> = {}): [T[], ReactNode] {
  const saved = useSyncExternalStore(subscribe, remembered, () => null);
  const [picked, setPicked] = useState<Order | null>(null);
  const placed = Object.keys(placeOf).length > 0;
  const order: Order = !placed ? "name" : picked ?? (saved === "name" ? "name" : "stall");
  const pick = (next: Order) => {
    setPicked(next);
    try { window.localStorage.setItem(KEY, next); } catch { /* storage is off: the choice lasts until the page is left */ }
  };
  const picker = placed ? (
    <div role="group" aria-label="Order of the list" className="flex flex-wrap gap-2">
      {CHOICES.map((c) => (
        <button key={c.id} type="button" aria-pressed={order === c.id} onClick={() => pick(c.id)}
          className={cx("min-h-11 rounded-[12px] border-[1.5px] px-4 font-semibold", order === c.id ? "border-ink bg-ink text-white" : "border-line bg-card hover:bg-soft")}>{c.label}</button>
      ))}
    </div>
  ) : null;
  return [sortHorseRows(rows, order === "stall" ? placeOf : null), picker];
}
