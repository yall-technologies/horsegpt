"use client";
import type { Vaccine } from "@/lib/vaccines";

/** Tick each vaccine that was in the shot, the core ones first. */
export function VaccineTicks({ vaccines }: { vaccines: Vaccine[] }) {
  const groups = [["Core (AAEP)", vaccines.filter((v) => v.core)], ["Risk-based (your vet decides)", vaccines.filter((v) => !v.core)]] as const;
  return (
    <fieldset className="grid gap-2 rounded-[12px] border border-line p-3">
      <legend className="px-1 font-semibold">Which vaccines were in it</legend>
      <p className="text-[15px] text-muted">A combination shot covers several: tick each one.</p>
      {groups.filter(([, list]) => list.length).map(([title, list]) => (
        <div key={title} className="grid gap-2">
          <p className="font-semibold">{title}</p>
          <div className="flex flex-wrap gap-2">
            {list.map((v) => (
              <label key={v.key} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 text-[16px] has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                <input type="checkbox" name="vaccine" value={v.key} className="h-5 w-5 accent-[#095751]" />{v.name}
              </label>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
