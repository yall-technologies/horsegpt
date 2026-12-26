"use client";
import { Icon } from "@core/ui/icons";
import { APP_ICONS } from "../config/looks";
import { iconLabel } from "../domain/admin-words";

export function AdminIconPicker({ value, onPick }: { value: string; onPick: (icon: string) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="label mb-1">Picture</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2">
        {APP_ICONS.map((name) => (
          <label key={name} title={iconLabel(name)} className="relative grid min-h-12 cursor-pointer place-items-center rounded-[12px] border border-control-line bg-card text-ink has-[:checked]:border-2 has-[:checked]:border-teal has-[:checked]:bg-teal-soft has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal">
            <input type="radio" name="icon" value={name} checked={value === name} onChange={() => onPick(name)} aria-label={iconLabel(name)} className="absolute inset-0 cursor-pointer opacity-0" />
            <Icon name={name} size={22} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
