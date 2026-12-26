import { Fact } from "@/components/breeding/bits";
import { money } from "@/lib/data/breeding";
import type { Facts } from "../services/load-papers";

/** The terms printed on a contract. */
export function ContractTerms({ terms }: { terms: Facts }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Fact label="Stallion">{terms.stallion ?? "Not set"}</Fact>
      <Fact label="Mare">{terms.mare ?? "Not set"}</Fact>
      <Fact label="Season">{terms.season_year}</Fact>
      <Fact label="Stud fee">{money(terms.fee_cents)}</Fact>
      <Fact label="Booking fee">{money(terms.booking_fee_cents)}</Fact>
      <Fact label="Chute fee">{money(terms.chute_fee_cents)}</Fact>
      <Fact label="Live foal guarantee">{terms.live_foal ? "Yes" : "No"}</Fact>
    </dl>
  );
}
