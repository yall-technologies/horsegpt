import { eventSanctions, eventShifts, eventStaff, type EventAccess } from "@/lib/data/producer";
import { SANCTION_STATUS, STAFF_ROLES, label, localInput, whenIn } from "@/lib/producer-core";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { RemoveButton } from "./remove";
import { addSanctionAction, addShiftAction, addStaffAction, removeStaffAction, shiftStatusAction } from "../../../office-actions";

export async function StaffSection({ a, tz }: { a: EventAccess; tz: string }) {
  const id = a.event.id;
  const [staff, shifts, sanctions] = await Promise.all([eventStaff(id), eventShifts(id), eventSanctions(id)]);
  const filled = shifts.rows.filter((s) => s.volunteer_id).length;
  const start = localInput(`${a.event.starts_on}T14:00:00Z`, tz);
  return (
    <div className="grid gap-6">
      <section aria-labelledby="stf-h" className="grid gap-3">
        <h2 id="stf-h">Staff</h2>
        <p className="text-[15.5px] text-muted">Secretaries and scorers run the office (entries, draw, scoring, money). Gate staff check riders in. Everyone on staff can post arena status.</p>
        {!staff.rows.length ? <p className="text-[15.5px]">Just you so far.</p> : (
          <ul className="grid gap-2">
            {staff.rows.map((s) => (
              <li key={`${s.user_id}-${s.role}`} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
                <span className="min-w-0 flex-1"><strong>{s.name}</strong>{s.member_no ? <span className="text-muted num"> · #{s.member_no}</span> : null} · {label(STAFF_ROLES, s.role)}</span>
                {a.isOwner && <OfficeForm action={removeStaffAction} hidden={{ event: id, user: s.user_id, role: s.role }} variant="ghost" size="sm" reset={false} inline label={`Remove ${s.name}`} submit={<>Remove<span className="sr-only">: {s.name}</span></>} />}
              </li>
            ))}
          </ul>
        )}
        {a.isOwner && (
          <Card>
            <OfficeForm action={addStaffAction} hidden={{ event: id }} submit="Add to staff" variant="secondary" label="Add staff">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Member number" htmlFor="stf-no" hint="On their member card in HorseGPT."><TextInput id="stf-no" name="member_no" inputMode="numeric" required aria-describedby="stf-no-hint" /></Field>
                <Field label="Job" htmlFor="stf-role"><Select id="stf-role" name="role" defaultValue="secretary">{STAFF_ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              </div>
            </OfficeForm>
          </Card>
        )}
      </section>

      <section aria-labelledby="vol-h" className="grid gap-3">
        <h2 id="vol-h">Volunteer shifts <span className="text-[15px] font-normal text-muted">({filled} of {shifts.rows.length} taken)</span></h2>
        {!shifts.rows.length ? <p className="text-[15.5px] text-muted">No shifts yet. Members see open shifts on the event page and take them.</p> : (
          <ul className="grid gap-2">
            {shifts.rows.map((s) => (
              <li key={s.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-3 md:grid-cols-[1fr_auto] md:items-center">
                <p><strong>{s.role}</strong> · <span className="num">{whenIn(s.starts_at, tz)} to {whenIn(s.ends_at, tz, false)}</span> · {s.volunteer_name ?? "Open"} <Badge tone={s.status === "done" ? "ok" : s.status === "no_show" ? "danger" : "neutral"}>{s.status.replace("_", " ")}</Badge>{s.hours_logged != null ? ` · ${s.hours_logged} h` : ""}</p>
                <div className="flex flex-wrap items-end gap-2">
                  {s.status === "taken" && (
                    <>
                      <OfficeForm action={shiftStatusAction} hidden={{ event: id, id: s.id, to: "done" }} variant="secondary" size="sm" reset={false} inline label={`Shift ${s.role} done`} submit={<>Done<span className="sr-only">: {s.role}</span></>}>
                        <Field label="Hours" htmlFor={`h-${s.id}`} className="w-20"><TextInput id={`h-${s.id}`} name="hours" inputMode="decimal" /></Field>
                      </OfficeForm>
                      <OfficeForm action={shiftStatusAction} hidden={{ event: id, id: s.id, to: "no_show" }} variant="ghost" size="sm" reset={false} inline label={`Shift ${s.role} no show`} submit="No show" />
                    </>
                  )}
                  {s.status === "open" && <RemoveButton eventId={id} table="volunteer_shifts" id={s.id} what={s.role} />}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Card>
          <OfficeForm action={addShiftAction} hidden={{ event: id }} submit="Add shifts" variant="secondary" label="Add volunteer shifts">
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Job" htmlFor="vs-role"><TextInput id="vs-role" name="role" required maxLength={80} placeholder="Gate" /></Field>
              <Field label="Starts" htmlFor="vs-a"><TextInput id="vs-a" name="starts_at" type="datetime-local" required defaultValue={start} /></Field>
              <Field label="Ends" htmlFor="vs-b"><TextInput id="vs-b" name="ends_at" type="datetime-local" required /></Field>
              <Field label="How many people" htmlFor="vs-n"><TextInput id="vs-n" name="count" inputMode="numeric" defaultValue="1" /></Field>
            </div>
          </OfficeForm>
        </Card>
      </section>

      <section aria-labelledby="san-h" className="grid gap-3">
        <h2 id="san-h">Sanction paperwork</h2>
        {!sanctions.rows.length ? <p className="text-[15.5px] text-muted">Nothing yet. Track each association you sanction with (NBHA, BBR, WPRA…).</p> : (
          <ul className="grid gap-2">
            {sanctions.rows.map((s) => (
              <li key={s.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-3">
                <p><strong>{s.association}</strong> <Badge tone={s.status === "approved" ? "ok" : s.status === "rejected" ? "danger" : "neutral"}>{label(SANCTION_STATUS, s.status)}</Badge>{s.submitted_on ? ` · sent ${s.submitted_on}` : ""}{s.note ? <span className="block text-[15px] text-muted">{s.note}</span> : null}</p>
                <OfficeForm action={addSanctionAction} hidden={{ event: id, id: s.id, association: s.association, submitted_on: s.submitted_on ?? "", note: s.note ?? "" }} variant="secondary" size="sm" reset={false} inline label={`Update ${s.association}`} submit={<>Update<span className="sr-only"> {s.association}</span></>}>
                  <Field label="Where it stands" htmlFor={`ss-${s.id}`} className="w-48"><Select id={`ss-${s.id}`} name="status" defaultValue={s.status}>{SANCTION_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
                </OfficeForm>
                <RemoveButton eventId={id} table="event_sanctions" id={s.id} what={s.association} />
              </li>
            ))}
          </ul>
        )}
        <Card>
          <OfficeForm action={addSanctionAction} hidden={{ event: id }} submit="Add sanction" variant="secondary" label="Add a sanction">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Association" htmlFor="sa-a"><TextInput id="sa-a" name="association" required maxLength={120} placeholder="NBHA" /></Field>
              <Field label="Where it stands" htmlFor="sa-s"><Select id="sa-s" name="status" defaultValue="draft">{SANCTION_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              <Field label="Date sent (optional)" htmlFor="sa-d"><TextInput id="sa-d" name="submitted_on" type="date" /></Field>
            </div>
            <Field label="Notes (permit number, fees paid…)" htmlFor="sa-n"><TextArea id="sa-n" name="note" maxLength={1000} /></Field>
          </OfficeForm>
        </Card>
      </section>
    </div>
  );
}
