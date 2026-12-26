"use client";
import { useActionState, useState, type ReactNode } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { saveAlertTimesAction } from "../actions/save-alert-times";
import type { AlertTimes } from "../data/alert-data";

function Tick({ name, on, onChange, children, hint }: { name: string; on: boolean; onChange?: (v: boolean) => void; children: ReactNode; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start gap-3">
      <input type="checkbox" name={name} value="1" defaultChecked={on} onChange={(e) => onChange?.(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-teal)]" />
      <span><span className="font-semibold">{children}</span>{hint && <span className="block text-[15px] text-muted">{hint}</span>}</span>
    </label>
  );
}

const Time = ({ id, label, value }: { id: string; label: string; value: string }) => (
  <Field label={label} htmlFor={id}><TextInput id={id} name={id} type="time" required defaultValue={value} /></Field>
);

export function AlertTimesForm({ t }: { t: AlertTimes }) {
  const [r, action, pending] = useActionState(saveAlertTimesAction, null);
  const [quiet, setQuiet] = useState(t.quietOn);
  const [morning, setMorning] = useState(t.morningOn);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="grid gap-5">
      <div className="grid gap-3">
        <Tick name="quiet_on" on={t.quietOn} onChange={setQuiet} hint="Date alerts wait until quiet hours end. Nothing is lost.">Hold my alerts at night</Tick>
        <div className="grid gap-3 sm:grid-cols-2" hidden={!quiet}><Time id="quiet_from" label="Quiet from" value={t.quietFrom} /><Time id="quiet_to" label="Until" value={t.quietTo} /></div>
      </div>
      <div className="grid gap-3">
        <Tick name="morning_on" on={t.morningOn} onChange={setMorning} hint="One notice with what's overdue and due today. Only on days with something on them.">Tell me what&apos;s due each morning</Tick>
        <div className="grid gap-3 sm:grid-cols-2 sm:items-end" hidden={!morning}><Time id="morning_at" label="What time" value={t.morningAt} /><Tick name="morning_email" on={t.morningEmail}>Email it to me too</Tick></div>
      </div>
      <Note r={r} />
      <div><Button type="submit" variant="primary" className="max-sm:w-full" disabled={pending}>{pending ? "Saving..." : "Save times"}</Button></div>
    </form>
  );
}
