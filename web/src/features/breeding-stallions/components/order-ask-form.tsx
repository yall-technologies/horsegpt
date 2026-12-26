import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure } from "@/components/breeding/bits";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { askForSemen } from "../actions/ask-for-semen";
import { TEXT } from "../config/limits";
import { KIND_WORDS } from "../domain/order-words";

export type SemenKind = keyof typeof KIND_WORDS;

export function AskForSemen({ booking, kinds, preferred, today, shipping, note }: {
  booking: string; kinds: SemenKind[]; preferred: string | null; today: string; shipping: string | null; note: string | null;
}) {
  return (
    <Disclosure summary="Order semen" id="order-semen">
      <ActionForm action={askForSemen} submit="Send the order" hidden={{ booking }}>
        {shipping && <p>{shipping}</p>}
        {note && <p className="whitespace-pre-line long-text">{note}</p>}
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Kind" htmlFor="so-kind">
            <Select id="so-kind" name="kind" defaultValue={kinds.find((k) => k === preferred) ?? kinds[0]}>{kinds.map((k) => <option key={k} value={k}>{KIND_WORDS[k]}</option>)}</Select>
          </Field>
          <Field label="Day you need it" htmlFor="so-on"><TextInput id="so-on" name="needed_on" type="date" min={today} required /></Field>
          <Field label="Doses" htmlFor="so-doses"><TextInput id="so-doses" name="doses" inputMode="numeric" defaultValue="1" /></Field>
        </div>
        <Field label="Ship to (name)" htmlFor="so-name"><TextInput id="so-name" name="ship_name" maxLength={TEXT.name} autoComplete="name" required /></Field>
        <Field label="Full address" htmlFor="so-addr"><TextArea id="so-addr" name="ship_address" maxLength={TEXT.address} autoComplete="street-address" required /></Field>
        <Field label="Phone there" htmlFor="so-phone"><TextInput id="so-phone" name="ship_phone" type="tel" maxLength={TEXT.phone} autoComplete="tel" /></Field>
        <Field label="Note (optional)" htmlFor="so-note" hint="If you or the other person is under 18, leave it empty. A parent can write to them.">
          <TextArea id="so-note" name="note" maxLength={TEXT.note} aria-describedby="so-note-hint" />
        </Field>
      </ActionForm>
    </Disclosure>
  );
}
