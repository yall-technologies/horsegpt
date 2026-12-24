import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDraft } from "@/lib/data/events";
import { EVENT_KINDS, KIND_LABEL } from "@/lib/events-core";
import { US_STATES } from "@core/config/states";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { deleteDraftAction, saveDraftAction } from "../../actions";

export const metadata: Metadata = { title: "Draft event" };

const dollars = (c: number) => (c ? String(c / 100) : "");

// A draft event read from a flyer: the member checks every field, fixes it, and saves. Only they can see it.
export default async function DraftPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const { new: fresh } = await searchParams;
  const d = await getDraft(id);
  if (!d) notFound();
  const e = d.event;
  const blanks = Math.max(2, 4 - d.classes.length);
  return (
    <div className="mx-auto grid max-w-[860px] gap-5">
      <nav aria-label="Breadcrumb" className="text-[15px]"><Link href="/events" className="font-semibold text-teal-dark underline underline-offset-4">Events</Link></nav>
      <PageHeader title="Check your draft event" sub="Only you can see this. Fix anything the flyer reading got wrong, then save.">
        <div className="mt-3"><ButtonLink href={`/events/${e.slug}`} variant="secondary" size="sm" icon="eye">See the event page</ButtonLink></div>
      </PageHeader>
      {fresh && (
        <p role="status" className="flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3">
          <Icon name="check" className="mt-0.5 shrink-0 text-ok" /><span><strong>I read the flyer.</strong> I filled in {d.classes.length} {d.classes.length === 1 ? "class" : "classes"} and the details below. Check each one: anything I couldn&apos;t read is blank.</span>
        </p>
      )}
      {d.flyerUrl && <p><a href={d.flyerUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-dark underline underline-offset-4">Open the flyer you added<span className="sr-only"> (opens in a new tab)</span></a></p>}
      <Card>
        <EventForm action={saveDraftAction} hidden={{ id: e.id }} submit="Save draft">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Event name" htmlFor="d-name" className="md:col-span-2"><TextInput id="d-name" name="name" required maxLength={160} defaultValue={e.name} /></Field>
            <Field label="Kind" htmlFor="d-kind">
              <Select id="d-kind" name="kind" defaultValue={e.kind}>{EVENT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select>
            </Field>
            <Field label="Entries close (optional)" htmlFor="d-close"><TextInput id="d-close" name="entries_close" type="date" defaultValue={e.entries_close_at?.slice(0, 10) ?? ""} /></Field>
            <Field label="First day" htmlFor="d-start"><TextInput id="d-start" name="starts_on" type="date" required defaultValue={e.starts_on} /></Field>
            <Field label="Last day (optional)" htmlFor="d-end"><TextInput id="d-end" name="ends_on" type="date" defaultValue={e.ends_on ?? ""} /></Field>
            <Field label="Venue" htmlFor="d-venue"><TextInput id="d-venue" name="venue" maxLength={160} defaultValue={e.venue ?? ""} /></Field>
            <Field label="Town" htmlFor="d-city"><TextInput id="d-city" name="city" maxLength={80} defaultValue={e.city ?? ""} /></Field>
            <Field label="State" htmlFor="d-state">
              <Select id="d-state" name="state" defaultValue={e.state ?? ""}><option value="">Not set</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
            </Field>
            <Field label="Entry or payment link (optional)" htmlFor="d-link"><TextInput id="d-link" name="payment_link" type="url" inputMode="url" placeholder="https://" maxLength={300} defaultValue={e.payment_link ?? ""} /></Field>
            <Field label="Show office contact (optional)" htmlFor="d-contact" className="md:col-span-2"><TextInput id="d-contact" name="contact" maxLength={300} defaultValue={e.contact ?? ""} /></Field>
            <Field label="About" htmlFor="d-about" className="md:col-span-2"><TextArea id="d-about" name="about" maxLength={4000} defaultValue={e.about ?? ""} /></Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-[17px] font-semibold">Classes</legend>
            {[...d.classes, ...Array.from({ length: blanks }, () => null)].map((c, i) => (
              <div key={c?.id ?? `new-${i}`} className="grid gap-2 rounded-[12px] bg-side p-3 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
                <input type="hidden" name="class_id" value={c?.id ?? ""} />
                <Field label={c ? `Class ${i + 1}` : "New class (optional)"} htmlFor={`c-name-${i}`}><TextInput id={`c-name-${i}`} name="class_name" maxLength={120} defaultValue={c?.name ?? ""} /></Field>
                <Field label="Entry fee ($)" htmlFor={`c-fee-${i}`}><TextInput id={`c-fee-${i}`} name="class_fee" inputMode="decimal" defaultValue={c ? dollars(c.entry_fee_cents) : ""} /></Field>
                <Field label="Added money ($)" htmlFor={`c-add-${i}`}><TextInput id={`c-add-${i}`} name="class_added" inputMode="decimal" defaultValue={c ? dollars(c.added_money_cents) : ""} /></Field>
                {c ? (
                  <label className="flex min-h-12 items-center gap-2 text-[15px]"><input type="checkbox" name="class_remove" value={c.id} className="h-5 w-5" />Remove</label>
                ) : <span />}
              </div>
            ))}
          </fieldset>
        </EventForm>
      </Card>
      <Card tone="cream" className="grid gap-2">
        <p><strong>Running this event?</strong> Approved organizers can publish it for entries from the <Link href="/producer" className="font-semibold text-teal-dark underline underline-offset-4">producer dashboard</Link>.</p>
        <EventForm action={deleteDraftAction} sure="Tap again to delete" hidden={{ id: e.id }} variant="danger" size="sm" submit="Delete this draft" />
      </Card>
    </div>
  );
}
