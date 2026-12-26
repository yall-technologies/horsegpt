"use client";

/** Tick one or many horses. */
export function HorseTicks({ horses, picked, onChange, note }: { horses: { id: string; name: string }[]; picked: string[]; onChange: (ids: string[]) => void; note?: string }) {
  return (
    <fieldset className="grid gap-2 rounded-[12px] border border-line p-3">
      <legend className="px-1 font-semibold">Which horses</legend>
      <div className="flex flex-wrap gap-2">
        {horses.map((h) => (
          <label key={h.id} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 text-[16px] has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
            <input type="checkbox" name="horse" value={h.id} checked={picked.includes(h.id)} className="h-5 w-5 accent-[#095751]"
              onChange={(e) => onChange(e.target.checked ? [...picked, h.id] : picked.filter((x) => x !== h.id))} />{h.name}
          </label>
        ))}
      </div>
      {note && <p className="text-[15px] text-muted">{note}</p>}
    </fieldset>
  );
}
