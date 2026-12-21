"use client";
import { useActionState } from "react";
import { requestEntryService, type ServiceFormState } from "@/app/(app)/services/actions";
import { Button, DynamicFields } from "@core/ui";
import { RequestSent } from "./request-sent";

export function EntryRequestForm() {
  const [s, run, pending] = useActionState<ServiceFormState, FormData>(requestEntryService, {});
  if (s.ticketNo !== undefined && !s.error) return <RequestSent ticketNo={s.ticketNo} dueAt={s.dueAt} what="entry service" />;
  const v = s.fields ?? {};
  return (
    <form action={run} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5" key={s.error ?? "fresh"}>
      <h2 className="text-[19px]">Ask us to do your entries</h2>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field"><label htmlFor="e-event">Event</label>
        <input id="e-event" name="event" className="input" required maxLength={160} defaultValue={v.event} placeholder="Show, rodeo or race name" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label htmlFor="e-date">Event date <span className="font-normal text-muted">(optional)</span></label>
          <input id="e-date" name="event_date" type="date" className="input" defaultValue={v.event_date} /></div>
        <div className="field"><label htmlFor="e-link">Event or entry link <span className="font-normal text-muted">(optional)</span></label>
          <input id="e-link" name="event_link" type="url" className="input" maxLength={500} defaultValue={v.event_link} placeholder="https://…" inputMode="url" /></div>
      </div>
      <div className="field"><label htmlFor="e-horses">Horse or horses</label>
        <input id="e-horses" name="horses" className="input" required maxLength={500} defaultValue={v.horses} placeholder="Registered names if you have them" /></div>
      <div className="field"><label htmlFor="e-rider">Rider</label>
        <input id="e-rider" name="rider" className="input" maxLength={120} defaultValue={v.rider} aria-describedby="e-rider-hint" />
        <p id="e-rider-hint" className="hint">For riders under 18, first name or initials is enough. A parent or guardian should send the request.</p></div>
      <div className="field"><label htmlFor="e-classes">Classes or divisions</label>
        <textarea id="e-classes" name="classes" className="input" rows={3} required maxLength={1000} defaultValue={v.classes} placeholder="For example: Open 4D, Youth 3D" /></div>
      <div className="field"><label htmlFor="e-notes">Anything else <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="e-notes" name="notes" className="input" rows={3} maxLength={2000} defaultValue={v.notes} placeholder="Stalls, RV spot, membership numbers you have…" /></div>
      <DynamicFields entityType="entry_run_result" entityUuid="" />
      <p className="text-[14.5px] text-muted">Don&rsquo;t send card numbers or passwords. HorseGPT never takes payment; you pay the event yourself.</p>
      <Button type="submit" variant="primary" icon="send" disabled={pending} className="sm:justify-self-start">{pending ? "Sending…" : "Send request"}</Button>
    </form>
  );
}
