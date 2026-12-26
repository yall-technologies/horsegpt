import { type EventPage, type MyHorse } from "@/lib/data/events";
import { canScratch, ENTRY_STATUS, money, when } from "@/lib/events-core";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { changeEntryAction, enterAction, scratchAction } from "../../actions";

import { Section } from "./section";
import { HorseOptions } from "@/components/horses/horse-options";

export function horseLabel(h: MyHorse) { return h.barn_name && h.barn_name !== h.name ? `${h.barn_name} (${h.name})` : h.name; }

export function EnterSection({ page, horses, tz, open, pre }: { page: EventPage; horses: MyHorse[]; tz: string; open: boolean; pre: { classId: string | null; horseId: string | null; rider: string } }) {
  const e = page.event;
  const classes = page.classes.filter((c) => c.status === "open");
  const closed = e.entries_close_at != null && new Date(e.entries_close_at) < new Date();
  const notYet = e.entries_open_at != null && new Date(e.entries_open_at) > new Date();
  const hidden = { slug: e.slug, event: e.id };
  const classById = new Map(page.classes.map((c) => [c.id, c]));
  return (
    <Section id="enter" title={e.kind === "race" ? "Race entries" : "Enter"} sub="Add as many classes as you like. Each goes to the show office; you can scratch or change it below.">
      {!open ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">{e.status === "draft" ? "This is a draft, so it isn't taking entries." : "This event isn't taking entries."}</p>
        : closed ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">Entries closed {when(e.entries_close_at, tz)}. Call the show office about late entries.</p>
        : notYet ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">Entries open {when(e.entries_open_at, tz)}.</p>
        : classes.length === 0 ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">No classes are open for entries right now.</p>
        : (
          <Card>
            <EventForm action={enterAction} hidden={hidden} submit="Send entry">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Class" htmlFor="en-class">
                  <Select id="en-class" name="class" required defaultValue={pre.classId ?? ""}>
                    <option value="" disabled>Pick a class</option>
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name} · {money(c.entry_fee_cents)}</option>)}
                  </Select>
                </Field>
                {horses.length ? (
                  <>
                    <Field label="Horse" htmlFor="en-horse" hint="Or pick Another horse and type its name.">
                      <Select id="en-horse" name="horse" defaultValue={pre.horseId ?? horses[0]?.id ?? ""}>
                        <HorseOptions horses={horses.map((h) => ({ id: h.id, name: horseLabel(h) }))} />
                        <option value="">Another horse (type the name)</option>
                      </Select>
                    </Field>
                    <Field label="Another horse's name" htmlFor="en-horse-name" hint="Only if the horse isn't in the list."><TextInput id="en-horse-name" name="horse_name" maxLength={120} autoComplete="off" /></Field>
                  </>
                ) : (
                  <Field label="Horse's name" htmlFor="en-horse-name" hint="You have no horses on HorseGPT yet, so type the name as it should show on the draw.">
                    <TextInput id="en-horse-name" name="horse_name" maxLength={120} autoComplete="off" required />
                  </Field>
                )}
                <Field label="Rider" htmlFor="en-rider" hint="As it should show on the draw."><TextInput id="en-rider" name="rider_name" maxLength={120} autoComplete="name" defaultValue={pre.rider} /></Field>
                <Field label="Start preference" htmlFor="en-pref">
                  <Select id="en-pref" name="start_pref" defaultValue="none">
                    <option value="none">No preference</option><option value="early">Early</option><option value="middle">Middle</option><option value="late">Late</option>
                  </Select>
                </Field>
                <Field label="Note for the office (optional)" htmlFor="en-notes"><TextInput id="en-notes" name="notes" maxLength={500} /></Field>
              </div>
            </EventForm>
          </Card>
        )}
      <div className="grid gap-2">
        <h3>Your entries</h3>
        {page.entries.length === 0 ? <p className="text-[15.5px] text-muted">No entries yet.</p> : (
          <ul className="grid gap-2">
            {page.entries.map((x) => {
              const c = classById.get(x.class_id);
              const myExtras = page.entryExtras.filter((y) => y.entry_id === x.id);
              return (
                <li key={x.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold long-text">{c?.name ?? "Class"} · {x.horse_name ?? "Your horse"}</p>
                      <p className="text-[15px] text-muted">{x.rider_name ? `${x.rider_name} · ` : ""}{money(x.fee_cents)}{x.back_number ? ` · back #${x.back_number}` : ""}{x.draw_position ? ` · draw #${x.draw_position}` : ""}{x.ride_at ? ` · ${when(x.ride_at, tz)}` : ""}</p>
                    </div>
                    <Badge tone={x.status === "scratched" || x.status === "cancelled" ? "danger" : x.status === "pending" ? "warn" : "ok"}>{ENTRY_STATUS[x.status] ?? x.status}</Badge>
                  </div>
                  {myExtras.length > 0 && <p className="text-[15px]">With: {myExtras.map((y) => `${page.extras.find((z) => z.id === y.event_extra_id)?.label ?? "extra"} × ${y.qty}`).join(", ")}</p>}
                  {canScratch(x.status) && (
                    <div className="flex flex-wrap items-start gap-2">
                      <EventForm action={scratchAction} hidden={{ slug: page.event.slug, entry: x.id }} variant="danger" size="sm" inline
                        submit={<>Scratch<span className="sr-only">: {c?.name} with {x.horse_name}</span></>} />
                      <details className="min-w-0 flex-1">
                        <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">Change rider or note<span className="sr-only"> for {c?.name}</span></summary>
                        <EventForm action={changeEntryAction} hidden={{ slug: page.event.slug, entry: x.id }} submit="Save change" variant="secondary" className="mt-2">
                          <div className="grid gap-3 md:grid-cols-3">
                            <Field label="Rider" htmlFor={`cr-${x.id}`}><TextInput id={`cr-${x.id}`} name="rider_name" defaultValue={x.rider_name ?? ""} maxLength={120} /></Field>
                            <Field label="Start preference" htmlFor={`cp-${x.id}`}>
                              <Select id={`cp-${x.id}`} name="start_pref" defaultValue={x.start_pref}>
                                <option value="none">No preference</option><option value="early">Early</option><option value="middle">Middle</option><option value="late">Late</option>
                              </Select>
                            </Field>
                            <Field label="Note" htmlFor={`cn-${x.id}`}><TextInput id={`cn-${x.id}`} name="notes" defaultValue={x.notes ?? ""} maxLength={500} /></Field>
                          </div>
                        </EventForm>
                      </details>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Section>
  );
}
