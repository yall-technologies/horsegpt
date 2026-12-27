import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { saveAccount } from "../actions/save-account";
import { FIELD } from "../config/limits";
import type { Account, StoreMember } from "../domain/types";

type Props = { shop: string; a?: Account; used?: boolean; people: StoreMember[]; member?: string; reasons: string[]; usualDays: number };
/** Opening a house account, or changing one. A member can only be tied to it after they picked this store themselves, and an account with charges is never handed to somebody else. */
export function AccountForm({ shop, a, used, people, member, reasons, usualDays }: Props) {
  const at = a?.id ?? member ?? "new", who = a?.member_id ?? member ?? "", person = people.find((p) => p.user_id === who);
  const theirs = used ? a?.member_id ?? a?.tied_to : null;
  const free = people.filter((p) => theirs ? p.user_id === theirs : !p.account_id || p.user_id === who);
  return (
    <ActionForm action={saveAccount} submit={a ? "Save account" : "Open the account"} hidden={{ shop, ...(a ? { account: a.id } : {}) }} className="gap-4">
      <Field label="Name on the account" htmlFor={`name-${at}`}><TextInput id={`name-${at}`} name="name" required maxLength={FIELD.line} defaultValue={a?.name ?? person?.name} /></Field>
      {(free.length > 0 || who) && (
        <Field label="Their HorseGPT account" htmlFor={`member-${at}`} hint={theirs ? "This account has charges on it, so it can't go to somebody else. Open a new account for them." : "Only people who picked your store show here. They can then see what they owe and charge orders."}>
          <Select id={`member-${at}`} name="member" defaultValue={who}><option value="">Not tied to anyone</option>{who && !person && <option value={who}>The member tied to it now</option>}{free.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</Select>
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone" htmlFor={`phone-${at}`}><TextInput id={`phone-${at}`} name="phone" type="tel" maxLength={FIELD.short} defaultValue={box(a?.phone)} /></Field>
        <Field label="Email" htmlFor={`email-${at}`}><TextInput id={`email-${at}`} name="email" type="email" maxLength={FIELD.line} defaultValue={box(a?.email)} /></Field>
        <Field label="The most they can owe, in dollars" htmlFor={`limit-${at}`} hint="Blank means no limit."><TextInput id={`limit-${at}`} name="limit" inputMode="decimal" defaultValue={dollarBox(a?.limit_cents)} /></Field>
        <Field label="Days to pay" htmlFor={`terms-${at}`} hint={`Blank uses ${usualDays}.`}><TextInput id={`terms-${at}`} name="terms" inputMode="numeric" defaultValue={box(a?.terms_days)} /></Field>
      </div>
      <Field label="Address" htmlFor={`address-${at}`}><TextArea id={`address-${at}`} name="address" maxLength={FIELD.address} defaultValue={box(a?.address)} /></Field>
      <MoreBox title="No sales tax, for farm use and others" keep>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Why they pay no tax" htmlFor={`why-${at}`}><Select id={`why-${at}`} name="exempt_reason" defaultValue={box(a?.exempt_reason)}><option value="">They pay tax</option>{[...new Set([...(a?.exempt_reason ? [a.exempt_reason] : []), ...reasons])].map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
          <Field label="Number on their form" htmlFor={`form-${at}`} hint="Keep the signed form itself in your files."><TextInput id={`form-${at}`} name="exempt_form" maxLength={FIELD.line} defaultValue={box(a?.exempt_form)} /></Field>
          <Field label="Form runs out" htmlFor={`until-${at}`} hint="After this day tax is charged again."><TextInput id={`until-${at}`} type="date" name="exempt_until" defaultValue={box(a?.exempt_until)} /></Field>
        </div>
      </MoreBox>
      <Field label="Note only you see" htmlFor={`note-${at}`}><TextArea id={`note-${at}`} name="note" maxLength={FIELD.note} defaultValue={box(a?.note)} /></Field>
      {a && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="closed" value="1" defaultChecked={Boolean(a.closed_at)} className="h-5 w-5 accent-teal" />This account is closed to new charges</label>}
    </ActionForm>
  );
}
