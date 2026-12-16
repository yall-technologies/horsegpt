"use client";
import { useActionState, useId, useRef } from "react";
import { enquiryAction, statusAction, type FormResult } from "@/app/(app)/business/actions";
import { Button } from "@/components/ui/button";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";

type Opt = readonly (readonly [string, string])[];
const OFFLINE: FormResult = { ok: false, message: "No signal, or the server didn't answer. Nothing was sent: try again." };

export function EnquiryForm({ types, wants, sizes }: { types: Opt; wants: Opt; sizes: Opt }) {
  const ref = useRef<HTMLFormElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (p, f) => {
    let r: FormResult;
    try { r = await enquiryAction(p, f); } catch { r = OFFLINE; }
    if (r?.ok) ref.current?.reset();
    return r;
  }, null);
  const id = useId();
  return (
    <form ref={ref} action={action} className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Name of your group or business" htmlFor={`${id}-org`}><TextInput id={`${id}-org`} name="org" required maxLength={120} autoComplete="organization" /></Field>
        <Field label="You are a" htmlFor={`${id}-type`}>
          <Select id={`${id}-type`} name="type" required defaultValue=""><option value="" disabled>Pick one</option>{types.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Field label="How many members (optional)" htmlFor={`${id}-size`}>
          <Select id={`${id}-size`} name="size" defaultValue=""><option value="">Not sure</option>{sizes.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">What would help (pick any)</legend>
        <div className="grid gap-2 md:grid-cols-2">
          {wants.map(([k, l]) => (
            <label key={k} className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3"><input type="checkbox" name="wants" value={k} className="h-5 w-5 accent-teal" />{l}</label>
          ))}
        </div>
      </fieldset>
      <Field label="Tell us what you need" htmlFor={`${id}-msg`} hint="We reply to the email on your HorseGPT account.">
        <TextArea id={`${id}-msg`} name="message" required minLength={10} maxLength={4000} rows={5} aria-describedby={`${id}-msg-hint`} />
      </Field>
      <div><Button type="submit" variant="primary" icon="send" disabled={pending}>{pending ? "Sending…" : "Send enquiry"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

export function StatusForm({ id: rowId, status, note, statuses }: { id: string; status: string; note: string | null; statuses: Opt }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (p, f) => { try { return await statusAction(p, f); } catch { return OFFLINE; } }, null);
  const id = useId();
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={rowId} />
      <div className="grid gap-2 md:grid-cols-[10rem_1fr_auto] md:items-end">
        <Field label="Status" htmlFor={`${id}-s`}><Select id={`${id}-s`} name="status" defaultValue={status}>{statuses.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Admin note" htmlFor={`${id}-n`}><TextInput id={`${id}-n`} name="note" maxLength={2000} defaultValue={note ?? ""} autoComplete="off" /></Field>
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
      <FormNote result={result} />
    </form>
  );
}
