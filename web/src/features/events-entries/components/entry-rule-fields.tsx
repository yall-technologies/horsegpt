import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { RULE_LENGTHS, type ClassRuleRow, type EventRuleRow } from "../domain/entry-rules";

/** One pick from an Admin list. A saved value that has since left the list stays, so saving doesn't erase it. */
const Choice = ({ id, name, label, any, choices, value }: { id: string; name: string; label: string; any: string; choices: string[]; value?: string | null }) => (
  <Field label={label} htmlFor={id}>
    <Select id={id} name={name} defaultValue={value ?? ""}>
      <option value="">{any}</option>
      {[...new Set(value ? [...choices, value] : choices)].map((c) => <option key={c} value={c}>{c}</option>)}
    </Select>
  </Field>
);

/** The show office's fields for how to get there and enter. Riders agree to the terms when they send an entry. */
export const EventRuleFields = ({ d, covers = [], grounds = [] }: { d?: Partial<EventRuleRow>; covers?: string[]; grounds?: string[] }) => (
  <>
    <div className="grid gap-3 md:grid-cols-2">
      <Choice id="ev-cover" name="cover" label="Indoor or outdoor" any="Not said" choices={covers} value={d?.cover} />
      <Choice id="ev-ground" name="ground" label="Ground" any="Not said" choices={grounds} value={d?.ground} />
    </div>
    <Field label="Street address (optional)" htmlFor="ev-address"><TextInput id="ev-address" name="address" maxLength={RULE_LENGTHS.address} defaultValue={d?.address ?? ""} autoComplete="street-address" /></Field>
    <Field label="Other ways to enter (optional)" htmlFor="ev-how" hint="For example: call the office Monday 9 to 5, or enter at the gate."><TextInput id="ev-how" name="enter_how" maxLength={RULE_LENGTHS.how} defaultValue={d?.enter_how ?? ""} aria-describedby="ev-how-hint" /></Field>
    <Field label="Entry terms (optional)" htmlFor="ev-terms" hint="Refunds, draw-outs, releases. Riders must agree to these before an entry is sent."><TextArea id="ev-terms" name="entry_terms" maxLength={RULE_LENGTHS.terms} defaultValue={d?.entry_terms ?? ""} aria-describedby="ev-terms-hint" /></Field>
  </>
);

/** The show office's fields for who can enter a class. A full class starts a waiting list on its own. */
export const ClassRuleFields = ({ k, p, registries = [] }: { k?: Partial<ClassRuleRow>; p: string; registries?: string[] }) => (
  <>
    <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-4">
      <Field label="Most entries (optional)" htmlFor={`${p}-limit`}><TextInput id={`${p}-limit`} name="entry_limit" inputMode="numeric" defaultValue={k?.entry_limit?.toString() ?? ""} /></Field>
      <Field label="Youngest age (optional)" htmlFor={`${p}-minage`}><TextInput id={`${p}-minage`} name="min_age" inputMode="numeric" defaultValue={k?.min_age?.toString() ?? ""} /></Field>
      <Field label="Oldest age (optional)" htmlFor={`${p}-maxage`}><TextInput id={`${p}-maxage`} name="max_age" inputMode="numeric" defaultValue={k?.max_age?.toString() ?? ""} /></Field>
      <Field label="Membership needed (optional)" htmlFor={`${p}-member`}><TextInput id={`${p}-member`} name="needs_membership" maxLength={RULE_LENGTHS.membership} defaultValue={k?.needs_membership ?? ""} /></Field>
    </div>
    <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-3">
      <Choice id={`${p}-registry`} name="registry" label="Registry" any="Any registry" choices={registries} value={k?.registry} />
      <Field label="Youngest horse (optional)" htmlFor={`${p}-minhorse`}><TextInput id={`${p}-minhorse`} name="min_horse_age" inputMode="numeric" defaultValue={k?.min_horse_age?.toString() ?? ""} /></Field>
      <Field label="Oldest horse (optional)" htmlFor={`${p}-maxhorse`}><TextInput id={`${p}-maxhorse`} name="max_horse_age" inputMode="numeric" defaultValue={k?.max_horse_age?.toString() ?? ""} /></Field>
    </div>
    <label className="flex min-h-12 items-start gap-3">
      <input type="checkbox" name="registered_only" defaultChecked={k?.registered_only ?? false} className="mt-1 h-5 w-5 shrink-0" />
      <span>Registered horses only</span>
    </label>
    <label className="flex min-h-12 items-start gap-3">
      <input type="checkbox" name="team_event" defaultChecked={k?.team_event ?? false} className="mt-1 h-5 w-5 shrink-0" />
      <span>Riders enter this class with a partner</span>
    </label>
  </>
);
