"use client";
import { useId, useState } from "react";
import { ActionForm } from "@/components/community/action-form";
import { Field, TextInput } from "@/components/care/fields";
import { startWatchAction } from "../actions/start-watch";
import { HorseTicks } from "./horse-ticks";

/** Pick the horses that may have been near a sick one and when the first temperature is taken. */
export function WatchForm({ horses, today, days, checks, alert }: { horses: { id: string; name: string }[]; today: string; days: number; checks: number; alert?: { id: string; title: string } }) {
  const id = useId();
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <ActionForm action={startWatchAction} submit="Start watching" hidden={alert ? { alert: alert.id } : undefined} className="gap-4">
      <p>For {days} days we remind you to take each horse&apos;s temperature {checks} times a day. A fever often shows before anything else does.</p>
      <HorseTicks horses={horses} picked={picked} onChange={setPicked} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First check: day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} min={today} required /></Field>
        <Field label="First check: time" htmlFor={`${id}-time`}><TextInput id={`${id}-time`} name="time" type="time" defaultValue="07:00" required /></Field>
      </div>
      <Field label="Why (optional)" htmlFor={`${id}-why`}><TextInput id={`${id}-why`} name="reason" maxLength={200} defaultValue={alert?.title ?? ""} autoComplete="off" /></Field>
    </ActionForm>
  );
}
