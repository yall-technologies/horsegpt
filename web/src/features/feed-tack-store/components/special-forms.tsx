"use client";
import { useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox } from "@core/forms/show";
import { saveSpecial } from "../actions/save-special";
import { stepSpecial } from "../actions/step-special";
import { FIELD, PAID_HOW } from "../config/limits";
import type { Special } from "../domain/types";

const check = "flex min-h-12 items-center gap-3", tick = "h-5 w-5 accent-teal";
/** Something to order in for one buyer. */
export function SpecialForm({ shop, x, accounts }: { shop: string; x?: Special; accounts: { id: string; name: string }[] }) {
  const at = x?.id ?? "new";
  return (
    <ActionForm action={saveSpecial} submit="Save special order" hidden={{ shop, ...(x ? { special: x.id } : {}) }} className="gap-4">
      <Field label="What to order in" htmlFor={`what-${at}`}><TextInput id={`what-${at}`} name="what" required maxLength={FIELD.line} defaultValue={x?.what} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {accounts.length > 0 && <Field label="House account" htmlFor={`acct-${at}`}><Select id={`acct-${at}`} name="account" defaultValue={box(x?.account_id)}><option value="">None</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>}
        <Field label="Who it's for" htmlFor={`buyer-${at}`} hint={accounts.length ? "Blank uses the name on the account." : undefined}><TextInput id={`buyer-${at}`} name="buyer" maxLength={FIELD.line} defaultValue={x?.buyer} /></Field>
        <Field label="Phone" htmlFor={`sphone-${at}`}><TextInput id={`sphone-${at}`} name="phone" type="tel" maxLength={FIELD.short} defaultValue={box(x?.phone)} /></Field>
        <Field label="How many" htmlFor={`sqty-${at}`}><TextInput id={`sqty-${at}`} name="qty" inputMode="numeric" defaultValue={x?.qty ?? 1} /></Field>
        <Field label="Price for one, in dollars" htmlFor={`price-${at}`}><TextInput id={`price-${at}`} name="price" required inputMode="decimal" defaultValue={dollarBox(x?.price_cents)} /></Field>
        <Field label="Deposit paid, in dollars" htmlFor={`dep-${at}`}><TextInput id={`dep-${at}`} name="deposit" inputMode="decimal" defaultValue={x?.deposit_cents ? dollarBox(x.deposit_cents) : ""} /></Field>
        <Field label="How they paid the deposit" htmlFor={`dhow-${at}`}><Select id={`dhow-${at}`} name="deposit_how" defaultValue={x?.deposit_how ?? "cash"}>{Object.entries(PAID_HOW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Who you order it from" htmlFor={`from-${at}`}><TextInput id={`from-${at}`} name="vendor" maxLength={FIELD.line} defaultValue={box(x?.vendor)} /></Field>
        <Field label="Should be here by" htmlFor={`due-${at}`}><TextInput id={`due-${at}`} type="date" name="due_on" defaultValue={box(x?.due_on)} /></Field>
      </div>
      <label className={check}><input type="checkbox" name="taxable" value="1" defaultChecked={x?.taxable ?? true} className={tick} />Charge sales tax on this</label>
      <Field label="Note" htmlFor={`snote-${at}`}><TextArea id={`snote-${at}`} name="note" maxLength={FIELD.long} defaultValue={box(x?.note)} /></Field>
    </ActionForm>
  );
}
/** The buyer picked it up: rings up the sale, less the deposit. */
export function PickedUp({ special, charge, left }: { special: string; charge: boolean; left: string }) {
  const [how, setHow] = useState(charge ? "account" : "cash");
  return (
    <ActionForm action={stepSpecial} submit="Picked up" hidden={{ special, to: "done" }}>
      <p><span>Left to pay before tax:</span> <span className="font-semibold num">{left}</span></p>
      <Field label="How they pay the rest" htmlFor={`rest-${special}`}><Select id={`rest-${special}`} name="how" value={how} onChange={(e) => setHow(e.target.value)}>{charge && <option value="account">Put it on their account</option>}<option value="cash">Cash</option><option value="check">Check</option><option value="other">Another way</option></Select></Field>
    </ActionForm>
  );
}
export function CallOff({ special, deposit }: { special: string; deposit: string | null }) {
  return (
    <ActionForm action={stepSpecial} submit="Call it off" variant="danger" hidden={{ special, to: "cancelled" }}>
      {deposit ? <label className={check}><input type="checkbox" name="deposit_back" value="1" className={tick} /><span>I gave the deposit back:</span> <span className="num">{deposit}</span></label> : <p>Nothing was paid yet.</p>}
    </ActionForm>
  );
}
