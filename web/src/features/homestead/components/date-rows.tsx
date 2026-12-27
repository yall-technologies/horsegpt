import { ActionForm } from "@/components/community/action-form";
import { Day, Due } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { dollars } from "@core/forms/show";
import { dateDone } from "../actions/date-done";
import { DATE_KIND, REPEATS, wordOf } from "../config/limits";
import type { House } from "../services/load-house";
import type { Drive, HomeDate, Ride } from "../services/rows";
import { CARD, Remove } from "./bits";

export function DateRow({ d, h, full = false }: { d: HomeDate; h: House; full?: boolean }) {
  const kind = wordOf(DATE_KIND, d.kind);
  return (
    <li className={CARD}>
      <p className="font-semibold long-text">{d.title}</p>
      <p className="text-[15px] text-muted long-text"><Facts parts={[<Due key="due" on={d.due_on} today={h.today} />, <Day key="day" on={d.due_on} today={h.today} />, kind !== d.title && kind, d.person_id && h.nameOf.get(d.person_id), d.amount_cents !== null && dollars(d.amount_cents), full && d.repeats !== "no" && wordOf(REPEATS, d.repeats)]} /></p>
      {d.notes && <p className="whitespace-pre-line text-[15px] long-text">{d.notes}</p>}
      {h.adult && <ActionForm action={dateDone} submit={d.kind === "bill" ? "It's paid" : "Done"} variant="secondary" hidden={{ id: d.id }} />}
      {full && h.adult && <Remove id={d.id} what="date" />}
    </li>
  );
}
const Where = ({ label, children }: { label: string; children: string }) => <p className="text-[15px] long-text"><span className="text-muted">{label}</span> <span>{children}</span></p>;
/** A ride with its place and time: only the rider and whoever answers for them get this one. `may` shows the remove button. */
export function RideRow({ r, h, may = false }: { r: Ride; h: House; may?: boolean }) {
  const driver = r.driver_id && h.nameOf.get(r.driver_id);
  return (
    <li className={CARD}>
      <p className="font-semibold long-text">{r.title}</p>
      <p className="text-[15px] text-muted"><Facts parts={[<span key="who">Car ride</span>, h.nameOf.get(r.rider_id), <Day key="day" on={r.on_date} today={h.today} />, r.pick_up_time]} /></p>
      {driver && <Where label="Driving:">{driver}</Where>}
      {r.pick_up_place && <Where label="Pick up:">{r.pick_up_place}</Where>}
      {r.drop_off_place && <Where label="Drop off:">{r.drop_off_place}</Where>}
      {r.notes && <p className="whitespace-pre-line text-[15px] long-text">{r.notes}</p>}
      {may && <Remove id={r.id} what="ride" />}
    </li>
  );
}
/** A ride the member drives for someone they don't answer for: the day only. */
export const DriveRow = ({ d, h }: { d: Drive; h: House }) => (
  <li className={CARD}>
    <p className="font-semibold long-text">{d.title}</p>
    <p className="text-[15px] text-muted"><Facts parts={[<span key="you">You&apos;re driving</span>, d.rider, <Day key="day" on={d.on_date} today={h.today} />]} /></p>
    <p className="text-[15px]"><span>Ask for the place and time:</span> <span className="font-semibold">{d.ask_name}</span></p>
  </li>
);
