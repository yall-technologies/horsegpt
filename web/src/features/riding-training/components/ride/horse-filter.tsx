"use client";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { HorseOptions } from "@/components/horses/horse-options";

// Pick a horse to filter by. Works as a plain GET form without JavaScript; with it, changes at once.
export function HorseFilter({ horses, current, path, label = "Show" }: { horses: { id: string; name: string }[]; current: string; path: string; label?: string }) {
  const router = useRouter();
  const id = useId();
  if (!horses.length) return null;
  return (
    <form method="get" action={path} className="flex flex-wrap items-end gap-2">
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <select id={id} name="horse" defaultValue={current} className="input min-h-12 appearance-auto pr-3"
          onChange={(e) => router.push(e.target.value ? `${path}?horse=${e.target.value}` : path)}>
          <option value="">All horses</option>
          <HorseOptions horses={horses} />
        </select>
      </div>
      <noscript><button type="submit" className="btn btn-secondary">Show</button></noscript>
    </form>
  );
}
