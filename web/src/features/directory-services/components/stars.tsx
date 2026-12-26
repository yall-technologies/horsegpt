import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";

const ALL = [1, 2, 3, 4, 5] as const;
/** Stars as a picture; the words beside it say the number. */
export function Stars({ value }: { value: number }) {
  return <span aria-hidden="true" className="inline-flex">{ALL.map((n) => <Icon key={n} name="star" size={18} className={cx(n <= Math.round(value) ? "fill-gold text-gold-ink" : "text-line")} />)}</span>;
}
export function StarPicker({ name, legend, picked, optional }: { name: string; legend: string; picked?: number; optional?: boolean }) {
  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-x-3">
      <legend className="float-left font-semibold">{legend}{optional && <span className="font-normal text-muted"> (optional)</span>}</legend>
      <div className="flex gap-1">
        {ALL.map((n) => (
          <label key={n} className="grid h-12 w-12 cursor-pointer place-items-center rounded-[12px] border-[1.5px] border-line font-semibold has-[:checked]:border-gold-line has-[:checked]:bg-gold has-[:focus-visible]:outline-2">
            <input type="radio" name={name} value={n} defaultChecked={picked === n} className="sr-only" aria-label={`${n} ${n === 1 ? "star" : "stars"}`} />{n}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
