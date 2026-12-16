import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import type { EventRow } from "@/lib/data/events-extra";

const KINDS: [string, string][] = [["show", "Horse show"], ["rodeo", "Rodeo"], ["jackpot", "Jackpot or barrel race"], ["race", "Race"], ["futurity", "Futurity"],
  ["clinic", "Clinic"], ["sale", "Sale"], ["series", "Series"], ["other", "Something else"]];

// The event form fields (new event and edit).
export function EventFields({ e }: { e?: EventRow }) {
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Event name" htmlFor="e-name"><TextInput id="e-name" name="name" required maxLength={160} defaultValue={e?.name} placeholder="For example: Winter Series barrel race" /></Field>
        <Field label="Kind" htmlFor="e-kind">
          <Select id="e-kind" name="kind" defaultValue={e?.kind ?? "show"}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Field label="First day" htmlFor="e-start"><TextInput id="e-start" name="startsOn" type="date" required defaultValue={e?.starts_on} /></Field>
        <Field label="Last day (optional)" htmlFor="e-end"><TextInput id="e-end" name="endsOn" type="date" defaultValue={e?.ends_on ?? ""} /></Field>
        <Field label="Venue" htmlFor="e-venue"><TextInput id="e-venue" name="venue" maxLength={160} defaultValue={e?.venue ?? ""} placeholder="Arena or grounds name" /></Field>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field label="Town" htmlFor="e-city"><TextInput id="e-city" name="city" maxLength={80} defaultValue={e?.city ?? ""} autoComplete="address-level2" /></Field>
          <Field label="State" htmlFor="e-state"><TextInput id="e-state" name="state" maxLength={2} defaultValue={e?.state ?? ""} placeholder="TX" autoComplete="address-level1" className="uppercase" /></Field>
        </div>
      </div>
      <Field label="About (optional)" htmlFor="e-about"><TextArea id="e-about" name="about" maxLength={4000} defaultValue={e?.about ?? ""} placeholder="Classes, added money, anything spectators should know" /></Field>
      <Field label="Contact for questions (optional)" hint="A business email or office number. Don't put a personal number here." htmlFor="e-contact">
        <TextInput id="e-contact" name="contact" maxLength={300} defaultValue={e?.contact ?? ""} aria-describedby="e-contact-hint" />
      </Field>
    </>
  );
}
