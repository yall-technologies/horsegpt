import { addDays, shortDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { removeAcreRow } from "../actions/remove";
import { LEASE_USE, LIST, RENT_BASIS, RENT_EVERY, wordOf } from "../config/limits";
import { onePayment, rentTotals } from "../domain/land-money";
import type { OneParcel } from "../services/load-parcel";
import type { Lease } from "../services/rows";
import { LeaseForm } from "./lease-form";
import { RentList } from "./rent-list";

const rentWords = (l: Lease) => l.rent_cents === null || l.rent_cents === 0 ? "No rent"
  : facts(dollars(onePayment(l.rent_cents, l.rent_basis, l.units)), wordOf(RENT_EVERY, l.rent_every)?.toLowerCase(), l.rent_basis !== "flat" && `${dollars(l.rent_cents)} ${wordOf(RENT_BASIS, l.rent_basis)?.toLowerCase()}`);

function OneLease({ d, l }: { d: OneParcel; l: Lease }) {
  const { today, rules } = d, out = l.side === "out", rents = d.rents.filter((r) => r.lease_id === l.id);
  const open = rents.filter((r) => !r.paid_on), paid = rents.filter((r) => r.paid_on).reverse(), until = addDays(today, rules.soonDays);
  const now = open.filter((r, i) => r.due_on <= until || i < LIST.nextRents), later = open.slice(now.length), t = rentTotals(rents, today);
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
      <h3 className="long-text">{out ? "Rented to" : "Rented from"} {l.other_name}</h3>
      <p className="text-[15px] text-muted long-text">{facts(wordOf(LEASE_USE, l.lease_use), l.ends_on ? `${shortDate(l.starts_on, today)} to ${shortDate(l.ends_on, today)}` : `Since ${shortDate(l.starts_on, today)}`, l.status === "ended" && "Over", l.other_contact)}</p>
      <p className="font-semibold">{rentWords(l)}</p>
      {t.late > 0 && <p className="font-semibold text-error">{t.late === 1 ? "1 payment is late" : `${t.late} payments are late`}, {dollars(t.lateCents)}.</p>}
      {t.paidCents > 0 && <p className="text-[15px]">{dollars(t.paidCents)} {out ? "came in" : "paid out"} this year.</p>}
      {l.renew_by && l.status === "active" && !l.renew_done_at && <p className="text-[15px]">Think about renewing by {shortDate(l.renew_by, today)}.</p>}
      {l.terms && <p className="text-[15px] long-text">{l.terms}</p>}
      {now.length > 0 && <RentList rents={now} today={today} out={out} />}
      {later.length > 0 && <MoreBox title="Later rent" count={later.length}><RentList rents={later} today={today} out={out} /></MoreBox>}
      {paid.length > 0 && <MoreBox title="Paid rent" count={paid.length}><RentList rents={paid} today={today} out={out} /></MoreBox>}
      <MoreBox title="Change this lease"><div className="grid gap-4"><LeaseForm parcel={d.p.id} l={l} today={today} renewDays={rules.renewDays} />
        <SureForm action={removeAcreRow} hidden={{ id: l.id, what: "lease" }} label="Delete this lease and its rent" sure="Tap again to delete it all" /></div></MoreBox>
    </li>
  );
}
/** Leases and rent, for the people who handle this land's money. */
export function LeasesPart({ d }: { d: OneParcel }) {
  if (!d.mayMoney) return null;
  return (
    <section className="grid gap-3" aria-labelledby="leases-title">
      <h2 id="leases-title">Leases and rent</h2>
      <MoreBox title="Add a lease"><LeaseForm parcel={d.p.id} today={d.today} renewDays={d.rules.renewDays} /></MoreBox>
      {d.leases.length === 0 ? <p className="text-muted">No leases yet. Rent dates show in Today.</p> : <ul className="grid gap-3">{d.leases.map((l) => <OneLease key={l.id} d={d} l={l} />)}</ul>}
    </section>
  );
}
