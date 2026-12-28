import Link from "next/link";
import { eventClasses, eventEntries, eventExtras, eventStalls, type EventAccess } from "@/lib/data/producer";
import { ENTRY_STATUS, entryCode, money } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { addEntryAction, stallAction, updateEntryAction } from "../../../office-actions-run";

export async function EntriesSection({ a }: { a: EventAccess; tz: string }) {
  const id = a.event.id;
  const [classes, entries, stalls, extras] = await Promise.all([eventClasses(id), eventEntries(id), eventStalls(id), eventExtras(id)]);
  if (entries.state === "error" || classes.state === "error") return <ErrorState title="Entries can't be read right now" body="Nothing is lost. Try again in a minute." />;
  const live = entries.rows.filter((e) => !["scratched", "cancelled"].includes(e.status));
  const checked = live.filter((e) => e.status === "checked_in").length;
  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-3 gap-2">
        {[["Entries", live.length], ["Checked in", checked], ["Scratched", entries.rows.length - live.length]].map(([k, v]) => (
          <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[22px] font-bold num">{v}</dd></div>
        ))}
      </dl>
      <p><Link href={`/producer/events/${id}/checkin`} className="underline">Open the gate check-in screen</Link> to scan entry QR codes or type back numbers.</p>
      {!classes.rows.length ? <EmptyState icon="flag" title="No classes yet" body="Add classes first; entries go into a class." action={{ label: "Add classes", href: `/producer/events/${id}?tab=classes` }} /> : classes.rows.map((c) => {
        const rows = entries.rows.filter((e) => e.class_id === c.id);
        return (
          <section key={c.id} aria-labelledby={`en-${c.id}`} className="grid gap-2">
            <h2 id={`en-${c.id}`} className="text-[19px]">{c.name} <span className="text-[15px] font-normal text-muted">({rows.filter((e) => !["scratched", "cancelled"].includes(e.status)).length} entered)</span></h2>
            {!rows.length ? <p className="text-[15.5px] text-muted">No entries in this class yet.</p> : (
              <ul className="grid gap-2">
                {rows.map((e) => (
                  <li key={e.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-3 md:grid-cols-[1fr_auto] md:items-center">
                    <div className="min-w-0">
                      <p className="font-semibold long-text">{e.draw_position ? <span className="num">#{e.draw_position} · </span> : null}{e.rider_name ?? "Rider"} on {e.horse_name ?? "horse"}</p>
                      <p className="flex flex-wrap items-center gap-2 text-[15px] text-muted">
                        <span>Code <span className="num font-semibold text-ink">{entryCode(e.id)}</span></span>
                        {e.back_number && <span>Back <span className="num font-semibold text-ink">{e.back_number}</span></span>}
                        <span>{money(e.fee_cents)}</span>
                        {e.rider_age != null && <span>Rider&apos;s age <span className="num font-semibold text-ink">{e.rider_age}</span></span>}
                        {e.horse_reg_number && <span className="long-text">Registration number <span className="num font-semibold text-ink">{e.horse_reg_number}</span></span>}
                        <Badge tone={e.status === "checked_in" ? "ok" : e.status === "scratched" ? "danger" : "neutral"}>{ENTRY_STATUS[e.status] ?? e.status}</Badge>
                      </p>
                    </div>
                    {a.canRun && (
                      <OfficeForm action={updateEntryAction} hidden={{ event: id, entry: e.id }} submit={<>Save<span className="sr-only"> entry for {e.horse_name}</span></>} variant="secondary" size="sm" reset={false} inline label={`Entry ${entryCode(e.id)}`}>
                        <Field label="Back no." htmlFor={`b-${e.id}`} className="w-24"><TextInput id={`b-${e.id}`} name="back" defaultValue={e.back_number ?? ""} maxLength={10} inputMode="numeric" /></Field>
                        <Field label="Status" htmlFor={`s-${e.id}`} className="w-40">
                          <Select id={`s-${e.id}`} name="status" defaultValue={e.status}>
                            {["pending", "entered", "paid", "checked_in", "scratched"].map((s) => <option key={s} value={s}>{ENTRY_STATUS[s]}</option>)}
                          </Select>
                        </Field>
                      </OfficeForm>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {a.canRun && classes.rows.length > 0 && (
        <Card>
          <h2 className="mb-3 text-[19px]">Add a walk-in entry</h2>
          <OfficeForm action={addEntryAction} hidden={{ event: id }} submit="Add entry" label="Add a walk-in entry">
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Class" htmlFor="we-class"><Select id="we-class" name="class" required>{classes.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
              <Field label="Rider" htmlFor="we-rider"><TextInput id="we-rider" name="rider" required maxLength={120} /></Field>
              <Field label="Horse" htmlFor="we-horse"><TextInput id="we-horse" name="horse" required maxLength={120} /></Field>
              <Field label="Back no. (optional)" htmlFor="we-back"><TextInput id="we-back" name="back" maxLength={10} inputMode="numeric" /></Field>
            </div>
          </OfficeForm>
        </Card>
      )}

      <section aria-labelledby="st-h" className="grid gap-2">
        <h2 id="st-h">Stall and RV bookings</h2>
        {!stalls.rows.length ? <p className="text-[15.5px] text-muted">{extras.rows.some((x) => x.kind === "stall" || x.kind === "rv") ? "No bookings yet. Riders book from the event page." : "Add a stall or RV price under Classes so riders can book."}</p> : (
          <ul className="grid gap-2">
            {stalls.rows.map((s) => (
              <li key={s.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-3 md:grid-cols-[1fr_auto] md:items-center">
                <p><strong>{s.qty} {s.kind === "rv" ? "RV spot" : "stall"}{s.qty > 1 ? "s" : ""}</strong> · {s.arrive_on} to {s.depart_on} · {extras.rows.find((x) => x.id === s.event_extra_id)?.label ?? ""} <Badge>{s.status}</Badge>{s.stall_label ? ` · ${s.stall_label}` : ""}</p>
                {s.status !== "cancelled" && (
                  <OfficeForm action={stallAction} hidden={{ event: id, id: s.id, to: s.status === "requested" ? "confirmed" : "checked_in" }} variant="secondary" size="sm" reset={false} inline label="Stall booking"
                    submit={s.status === "requested" ? "Confirm" : "Check in"}>
                    <Field label="Stall or spot no." htmlFor={`sl-${s.id}`} className="w-36"><TextInput id={`sl-${s.id}`} name="stall" defaultValue={s.stall_label ?? ""} maxLength={40} /></Field>
                  </OfficeForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
