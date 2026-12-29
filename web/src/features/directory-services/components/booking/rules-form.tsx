import { givePass } from "../../actions/give-pass";
import { saveRules } from "../../actions/save-rules";
import { bookingRules } from "../../data/booking";
import type { MyBusiness } from "../../domain/types";
import { dayText } from "../../domain/words";
import { BizForm } from "../biz-form";
import { PickField, TextField, TickField } from "../fields";
import { Fold, Quiet } from "../frame";

/** How one thing I open for booking behaves, and the packs clients already paid for. */
export async function OfferRules({ offer, pages }: { offer: string; pages: MyBusiness[] }) {
  const r = await bookingRules(offer);
  if (!r) return null;
  const packs = r.passes ?? [], clients = r.clients ?? [];
  return (
    <>
      <Fold title="Booking rules">
        <BizForm action={saveRules} submit="Save rules" hidden={{ offer }}>
          {pages.length > 0 && <PickField label="Shows on this page" name="page" options={pages.map((p) => [p.id, p.name] as const)} any="No page" defaultValue={r.page ?? ""} />}
          <TickField name="yes_at_once" label="Say yes to every booking" hint="They're booked as soon as they pick a time. You still get an alert." defaultChecked={r.yes_at_once} />
          <TickField name="needs_address" label="Ask for the address" hint="For work you travel to." defaultChecked={r.needs_address} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Minutes between bookings" name="gap_minutes" inputMode="numeric" defaultValue={r.gap_minutes} hint="Time to drive or set up." />
            <TextField label="Hours ahead they must book" name="notice_hours" inputMode="numeric" defaultValue={r.notice_hours} />
            <TextField label="Days ahead they can book" name="ahead_days" inputMode="numeric" defaultValue={r.ahead_days} />
            <TextField label="Hours before to cancel or move" name="cancel_hours" inputMode="numeric" defaultValue={r.cancel_hours} />
            <TextField label="Remind them again after (weeks)" optional name="again_weeks" inputMode="numeric" defaultValue={r.again_weeks ?? ""} hint="Like 6 for a farrier." />
          </div>
        </BizForm>
      </Fold>
      <Fold title={packs.length ? `Packs (${packs.length})` : "Packs"}>
        <p className="text-[15px] text-muted">Somebody paid you for 5 lessons or 10 trims? Give them a pack and each booking uses one.</p>
        {packs.length > 0 && <ul className="grid gap-2">{packs.map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-2 border-b border-line py-2"><span className="long-text"><strong>{p.who}</strong>{p.note && ` · ${p.note}`}{p.good_until && ` · through ${dayText(p.good_until)}`}</span><span className="num">{p.total - p.used} of {p.total} left</span></li>)}</ul>}
        {clients.length === 0 ? <Quiet>Packs go to clients with a HorseGPT account. Tie this to your page and they show up here after their first booking.</Quiet> : (
          <BizForm action={givePass} submit="Give the pack" hidden={{ offer }} variant="secondary" after="clear">
            <div className="grid gap-3 sm:grid-cols-2"><PickField label="Client" name="client" options={clients.map((c) => [c.id, c.name] as const)} /><TextField label="How many visits" name="total" inputMode="numeric" required /><TextField label="Good until" optional name="good_until" type="date" /><TextField label="Note" optional name="note" maxLength={200} placeholder="Paid Mar 3" /></div>
          </BizForm>
        )}
      </Fold>
    </>
  );
}
