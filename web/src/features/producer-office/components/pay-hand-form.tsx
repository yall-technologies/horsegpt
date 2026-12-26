"use client";
import { useRef, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { payHandAction } from "../actions/pay-hand";
import type { OfficeResult } from "../domain/form";
import { PAY_METHODS } from "../domain/pay-lines";

const newId = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID()
  : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16)));

/** "Hand over" for one person. The id is made here and kept until the save works, so a double tap pays once. */
export function PayHandForm({ eventId, payee, rowId, name, left }: { eventId: string; payee: string; rowId: string; name: string; left: string | null }) {
  const client = useRef("");
  const [saved, setSaved] = useState("");
  const act = async (prev: OfficeResult, f: FormData) => {
    client.current ||= newId();
    f.set("client", client.current);
    const result = await payHandAction(prev, f);
    if (result?.ok) { client.current = ""; setSaved(result.message); }
    return result;
  };
  if (left === null) return saved ? <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2 font-semibold">{saved}</p> : null;
  return (
    <OfficeForm action={act} hidden={{ event: eventId, payee }} submit={<>Hand over<span className="sr-only">: {name}</span></>} label={`Hand over to ${name}`}>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Amount to hand over ($)" htmlFor={`${rowId}-amt`}><TextInput key={left} id={`${rowId}-amt`} name="amount" inputMode="decimal" defaultValue={left} required /></Field>
        <Field label="How you paid" htmlFor={`${rowId}-how`}><Select id={`${rowId}-how`} name="method" defaultValue="check">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Check number (optional)" htmlFor={`${rowId}-no`}><TextInput id={`${rowId}-no`} name="check_no" maxLength={30} inputMode="numeric" /></Field>
      </div>
    </OfficeForm>
  );
}
