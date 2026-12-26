import { Badge } from "@core/ui/badge";
import { STATUS_LABEL, whenText } from "@/lib/booking-core";
import { childBookings } from "../../data/booking";

/** What a parent's linked children booked, with whom and where. Nothing shows for anybody else. */
export async function ChildBookings() {
  const { rows } = await childBookings();
  if (!rows.length) return null;
  return (
    <section aria-labelledby="child-h" className="grid gap-3">
      <h2 id="child-h">Booked by your children</h2>
      <ul className="grid gap-2" aria-label="Booked by your children">
        {rows.map((b) => (
          <li key={b.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="min-w-0 flex-1 font-semibold long-text">{b.child}: {b.title}</span><Badge tone={STATUS_LABEL[b.status].tone}>{STATUS_LABEL[b.status].label}</Badge></p>
            <p className="text-[15.5px]">{whenText(b.starts_at, b.tz)} · With {b.pro}</p>
            {b.address && <p className="text-[15px] long-text">They come to {b.address}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
