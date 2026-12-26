import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";

const MOST = 5;
export const STAR_VALUES = Array.from({ length: MOST }, (_, n) => n + 1);
const SIZE = 18;

/** Stars to look at: 1 to 5, read out as words. */
export function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="inline-flex gap-0.5 text-gold-ink">
      {STAR_VALUES.map((n) => <Icon key={n} name="star" size={SIZE} fill={n <= Math.round(value) ? "currentColor" : "none"} className={cx(n > Math.round(value) && "opacity-50")} />)}
    </span>
  );
}
