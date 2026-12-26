"use client";
import { useState } from "react";
import { useOnHydrated } from "@core/ui/use-on-hydrated";
import { readStarred } from "./starred";

/** The choices inside every "Horse" list: starred horses first, then all of them. Used on every screen where a horse is picked. */
export function HorseOptions({ horses }: { horses: { id: string; name: string }[] }) {
  const [starred, setStarred] = useState<string[]>([]);
  useOnHydrated(() => setStarred(readStarred()));
  const first = horses.filter((h) => starred.includes(h.id));
  // The full list never moves, so a horse already picked stays picked when the starred ones appear above it.
  return (
    <>
      {first.length > 0 && first.length < horses.length && <optgroup label="Starred">{first.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</optgroup>}
      {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
    </>
  );
}
