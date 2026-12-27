import { Field, Select } from "@/components/care/fields";
import { usd } from "@/lib/market/core";
import type { Quote } from "../actions/basket-price";
import type { BasketArea } from "../domain/basket-store-parts";

const Row = ({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) => (
  <div className={strong ? "flex justify-between gap-3 text-[19px] font-bold" : "flex justify-between gap-3"}><dt>{label}</dt><dd className="num">{usd(cents)}</dd></div>
);
/** The sum under a basket: tax only where the store charges it. */
export function TotalPart({ totals: t, ship, drive }: { totals: NonNullable<Quote["totals"]>; ship: boolean; drive: boolean }) {
  return (
    <>
      <dl className="grid gap-1">
        <Row label="Items" cents={t.items_cents} />
        {t.off_cents > 0 && <Row label="Code takes off" cents={t.off_cents} />}
        {(ship || drive) && <Row label={drive ? "Delivery" : "Shipping"} cents={t.ship_cents} />}
        {t.tax_cents > 0 && <Row label="Sales tax" cents={t.tax_cents} />}
        <Row label="Total" cents={t.total_cents} strong />
      </dl>
      {t.exempt_reason && <p className="text-[15px]"><span>No sales tax:</span> {t.exempt_reason}</p>}
    </>
  );
}
/** The day a store drives to the buyer's area. Any day is fine too. */
export function AreaPart({ area }: { area: BasketArea }) {
  return (
    <>
      {area.least && <p className="text-[15px] text-muted"><span>Smallest order there:</span> <span className="num">{area.least}</span></p>}
      <Field label="Delivery day" htmlFor="basket-day" hint="The store tells you when it's on the way."><Select id="basket-day" name="on_day"><option value="">Any day they come</option>{area.days.map((d) => <option key={d.day} value={d.day}>{d.words}</option>)}</Select></Field>
    </>
  );
}
