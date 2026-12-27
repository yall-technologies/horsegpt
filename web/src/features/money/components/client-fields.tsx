import { Field, TextArea, TextInput } from "@/components/care/fields";
import { saveClient } from "../actions/client-save";
import { INVOICE } from "../config/invoice-limits";
import { WORDS } from "../config/money-limits";
import type { OwnClient } from "../data/invoice-people";
import { SaveForm } from "./save-form";

/** The form for one person without an account: new, or being changed. */
export function ClientForm({ barn, client }: { barn: string; client?: OwnClient }) {
  const id = `client-${client?.id ?? "new"}`;
  return (
    <SaveForm action={saveClient} label={client ? "Save changes" : "Add client"} name={client ? `Change ${client.name}` : "Add a client"}>
      <input type="hidden" name="barn" value={barn} />
      <input type="hidden" name="id" value={client?.id ?? ""} />
      <Field label="Name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={WORDS.name} defaultValue={client?.name} autoComplete="off" /></Field>
      <Field label="Email" htmlFor={`${id}-email`}><TextInput id={`${id}-email`} name="email" type="email" maxLength={INVOICE.email} defaultValue={client?.email ?? ""} autoComplete="off" /></Field>
      <Field label="Phone" htmlFor={`${id}-phone`}><TextInput id={`${id}-phone`} name="phone" type="tel" maxLength={INVOICE.phone} defaultValue={client?.phone ?? ""} autoComplete="off" /></Field>
      <Field label="Address" htmlFor={`${id}-address`}><TextInput id={`${id}-address`} name="address" maxLength={INVOICE.address} defaultValue={client?.address ?? ""} autoComplete="off" /></Field>
      <Field label="Your notes" htmlFor={`${id}-notes`} hint="Don't put bank, card or tax numbers here."><TextArea id={`${id}-notes`} name="notes" maxLength={WORDS.notes} defaultValue={client?.notes ?? ""} aria-describedby={`${id}-notes-hint`} /></Field>
    </SaveForm>
  );
}
