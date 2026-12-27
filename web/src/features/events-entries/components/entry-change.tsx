import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { HorseOptions } from "@/components/horses/horse-options";
import { money } from "@/lib/events-core";
import { readLiveFlag } from "@core/policy/live-flag";
import { requestEntryAction } from "../actions/request-entry";
import { entryRequests } from "../data/requests";
import type { CartHorse } from "../domain/entry-lines";
import { isMoney } from "../domain/requests";
import { linkClass } from "./section";

type Mine = { id: string; status: string; fee_cents: number; paid_how?: string | null };
const summary = `inline-flex min-h-12 cursor-pointer items-center ${linkClass}`;
const IN = ["pending", "entered", "paid"], OUT = ["scratched", "cancelled"];

/** After an entry is in: another horse, handing it to someone, or credit or a refund once it's scratched. */
export async function EntryChange({ slug, eventId, entry, label, horses, people }: {
  slug: string; eventId: string; entry: Mine; label: string; horses: CartHorse[]; people: { user_id: string; name: string }[];
}) {
  if (!(await readLiveFlag("event_requests"))) return null;
  const id = entry.id, about = <span className="sr-only">: {label}</span>;
  if (OUT.includes(entry.status)) {
    if (!entry.paid_how || !entry.fee_cents) return null;
    const { rows, failed } = await entryRequests(eventId);
    if (failed || rows.some((r) => r.entry_id === id && isMoney(r.kind) && r.status !== "no")) return null;
    return (
      <div className="grid gap-2">
        <p className="text-[15px]">You paid {money(entry.fee_cents)} for this entry. The office decides what comes back.</p>
        {([["credit", "Ask for credit"], ["refund", "Ask for a refund"]] as const).map(([kind, words]) => (
          <details key={kind}>
            <summary className={summary}>{words}{about}</summary>
            <EventForm action={requestEntryAction} hidden={{ slug, entry: id, kind }} submit={<>{words}{about}</>} variant="secondary" className="mt-2">
              <Field label="Reason (optional)" htmlFor={`e${kind}-${id}`}><TextInput id={`e${kind}-${id}`} name="reason" maxLength={500} /></Field>
            </EventForm>
          </details>
        ))}
      </div>
    );
  }
  if (!IN.includes(entry.status)) return null;
  return (
    <div className="grid gap-1">
      <details>
        <summary className={summary}>Change the horse{about}</summary>
        <EventForm action={requestEntryAction} hidden={{ slug, entry: id, kind: "horse" }} submit={<>Change the horse{about}</>} variant="secondary" className="mt-2">
          <p className="text-[15px] text-muted">The office has to agree once entries are closed.</p>
          <div className="grid gap-3 md:grid-cols-3">
            {horses.length > 0 && <Field label="Horse" htmlFor={`eh-${id}`}><Select id={`eh-${id}`} name="horse" defaultValue=""><option value="">Another horse (type the name)</option><HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} /></Select></Field>}
            <Field label={horses.length ? "Another horse's name" : "Horse's name"} htmlFor={`en-${id}`}><TextInput id={`en-${id}`} name="horse_name" maxLength={120} autoComplete="off" /></Field>
            <Field label="Registration number (optional)" htmlFor={`eg-${id}`}><TextInput id={`eg-${id}`} name="reg_number" maxLength={60} autoComplete="off" /></Field>
          </div>
        </EventForm>
      </details>
      <details>
        <summary className={summary}>Hand this entry to someone{about}</summary>
        <div className="mt-2 grid gap-3">
          <p className="text-[15px] text-muted">They have to say yes, and the office too once entries are closed. Money between the two of you is between you.</p>
          {people.length ? (
            <EventForm action={requestEntryAction} hidden={{ slug, entry: id, kind: "pass" }} submit={<>Ask them{about}</>} variant="secondary">
              <div className="grid items-start gap-3 md:grid-cols-2">
                <Field label="Who gets it" htmlFor={`ep-${id}`}><Select id={`ep-${id}`} name="to" defaultValue=""><option value="" disabled>Pick someone</option>{people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</Select></Field>
                <Field label="Note (optional)" hint="Goes along only if the two of you can message each other here." htmlFor={`eo-${id}`}><TextInput id={`eo-${id}`} name="reason" maxLength={500} /></Field>
              </div>
            </EventForm>
          ) : <p className="text-[15px]">Follow them on HorseGPT first, then hand it over here.</p>}
        </div>
      </details>
    </div>
  );
}
