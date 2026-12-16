import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icons";
import { centsLabel, methodLabel, stallionHref } from "@/lib/incentives";
import type { DirectoryStallion } from "@/lib/data/breeding";
import type { Listing } from "@/lib/directory-core";

/** Stallions that members stand at stud and take bookings for (from their stallion pages). Fee, shipping and place shown as set by the owner. */
export function StandingStallions({ rows }: { rows: DirectoryStallion[] }) {
  return (
    <section aria-labelledby="ss-standing" className="grid gap-3">
      <h2 id="ss-standing" className="text-[19px]">Stallions standing with members</h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((s) => {
          const fee = centsLabel(s.fee_cents);
          return (
            <li key={s.animal_id}>
              <Link href={stallionHref(s.name)} className="flex h-full min-h-16 flex-col gap-1 rounded-[16px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side hover:text-ink md:p-4">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[17px] font-semibold long-text">{s.name}</span>
                  <Badge tone="teal">Taking bookings</Badge>
                </span>
                <span className="text-[17px] font-bold num">{fee ? `${fee} stud fee${s.fee_year ? ` (${s.fee_year})` : ""}` : "Fee on request"}</span>
                <span className="text-[15px] text-muted">{[s.breed, s.color, s.foal_year ? `foaled ${s.foal_year}` : null].filter(Boolean).join(" · ") || "Stallion"}</span>
                {s.methods?.length ? <span className="text-[15px]">{s.methods.map(methodLabel).join(", ")}</span> : null}
                {(s.station_name || s.state) && <span className="flex items-center gap-1 text-[15px] text-muted"><Icon name="pin" size={16} />{[s.station_name, s.state].filter(Boolean).join(", ")}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Stud farms and breeding stations from the business directory. */
export function BreedingStations({ rows }: { rows: Listing[] }) {
  return (
    <section aria-labelledby="ss-stations" className="grid gap-3">
      <h2 id="ss-stations" className="text-[19px]">Breeding stations and stud farms</h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((b) => (
          <li key={b.listing_id}>
            <Link href={`/businesses/${b.slug}`} className="flex h-full min-h-16 flex-col gap-1 rounded-[16px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side hover:text-ink md:p-4">
              <span className="text-[17px] font-semibold long-text">{b.name}</span>
              {b.type_label && <span className="text-[15px] text-muted">{b.type_label}</span>}
              {b.services?.length ? <span className="text-[15px] long-text">{b.services.slice(0, 4).join(", ")}</span> : null}
              {(b.city || b.state) && <span className="flex items-center gap-1 text-[15px] text-muted"><Icon name="pin" size={16} />{[b.city, b.state].filter(Boolean).join(", ")}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
