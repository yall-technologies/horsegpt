import { STATUS_WORDS, type Breeding } from "@/lib/data/breeding-types";
import { BOOKING_WORDS } from "../domain/contract-words";
import { HomeRow } from "./home-row";

/** Bookings a linked child asked for. Their parent follows them here and signs the papers. */
export function HomeFamily({ rows }: { rows: Breeding[] }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby="family-h" className="grid gap-3">
      <h2 id="family-h">My child&apos;s bookings</h2>
      <ul className="grid gap-2 md:grid-cols-2">
        {rows.map((b) => (
          <li key={b.id}><HomeRow href={`/breeding/${b.id}`} title={`${b.mare_name ?? "Mare"} × ${b.stallion_name ?? "stallion"}`}
            sub={`${b.season_year} season · ${b.status === "booked" && b.booking_state ? BOOKING_WORDS[b.booking_state] : STATUS_WORDS[b.status]}`} /></li>
        ))}
      </ul>
    </section>
  );
}
