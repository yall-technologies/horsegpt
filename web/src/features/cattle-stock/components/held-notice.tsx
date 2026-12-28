import { longDate } from "@/lib/care-dates";
import type { Held } from "../domain/hold";

/** Names the animals with medicine still in them, and the box that must be ticked to sell them all the same. */
export function HeldNotice({ held }: { held: Held[] }) {
  if (!held.length) return null;
  return (
    <div className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-gold-ink">
      <h2 className="text-[17px]">Still has medicine in them</h2>
      <ul>{held.map((h) => <li key={h.id}>{`Tag ${h.tag}: held through ${longDate(h.until)}`}</li>)}</ul>
      <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" name="sell_anyway" className="h-6 w-6 accent-teal" />Sell anyway</label>
    </div>
  );
}
