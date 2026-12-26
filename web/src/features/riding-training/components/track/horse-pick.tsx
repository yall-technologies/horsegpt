"use client";
import { Select } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { cx } from "@core/ui/cx";

const TAPS = 6;
export type Horse = { id: string; name: string };

/** Pick the horse with one tap. More than one: the first is ridden, the rest came along. */
export function HorsePick({ horses, picked, onChange, legend }: { horses: Horse[]; picked: string[]; onChange: (ids: string[]) => void; legend: string }) {
  const toggle = (id: string) => onChange(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  // Past a few horses the ones picked from the list join the buttons.
  const shown = horses.filter((h, i) => i < TAPS || picked.includes(h.id));
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {shown.map((h) => {
          const at = picked.indexOf(h.id);
          return (
            <button key={h.id} type="button" aria-pressed={at >= 0} onClick={() => toggle(h.id)}
              className={cx("inline-flex min-h-14 max-w-full items-center gap-2 rounded-[12px] border-[1.5px] px-4 text-[17px] font-semibold", at >= 0 ? "border-teal bg-teal text-white" : "border-line bg-card text-ink")}>
              <span className="long-text">{h.name}</span>{picked.length > 1 && at >= 0 && <span className="font-normal">{at === 0 ? "ridden" : "came along"}</span>}
            </button>
          );
        })}
      </div>
      {horses.length > TAPS && (
        <Select aria-label="More horses" value="" onChange={(e) => { if (e.target.value && !picked.includes(e.target.value)) toggle(e.target.value); }}>
          <option value="">More horses</option>
          <HorseOptions horses={horses} />
        </Select>
      )}
    </fieldset>
  );
}
