"use client";
export type HaulKind = "have_room" | "need_ride";
const KINDS = [["have_room", "I have room"], ["need_ride", "I need a ride"]] as const;

export function HaulKindPicker({ kind, onPick }: { kind: HaulKind; onPick: (k: HaulKind) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">What are you posting?</legend>
      <div className="grid grid-cols-2 gap-2">
        {KINDS.map(([v, l]) => (
          <label key={v} className={`flex min-h-14 items-center gap-2 rounded-[12px] border-[1.5px] px-3 font-semibold ${kind === v ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
            <input type="radio" name="kind" value={v} checked={kind === v} onChange={() => onPick(v)} className="h-5 w-5 accent-[var(--color-teal)]" />{l}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
