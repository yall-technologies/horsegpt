"use client";
import { useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { fixAction } from "../actions/fix";
import { FIX_FIELDS } from "../config/fix-fields";

/** Shows only the box the picked fact needs: a day, a day and time, or words. */
export function FixForm({ event, tz }: { event: { id: string; slug: string }; tz: string }) {
  const [field, setField] = useState("starts_on");
  const ask = FIX_FIELDS.find((x) => x.key === field)?.ask;
  return (
    <EventForm action={fixAction} hidden={{ slug: event.slug, event: event.id, tz }} submit="Send" variant="secondary">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="What's wrong?" htmlFor="fx-field"><Select id="fx-field" name="field" value={field} onChange={(e) => setField(e.target.value)}>{FIX_FIELDS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select></Field>
        {(ask === "day" || ask === "time") && <Field label="The right day" htmlFor="fx-day"><TextInput id="fx-day" name="day" type="date" /></Field>}
        {ask === "time" && <Field label="Time (optional)" htmlFor="fx-time" hint="Empty means the end of that day."><TextInput id="fx-time" name="time" type="time" /></Field>}
        {ask === "value" && <Field label="The right answer" htmlFor="fx-value"><TextInput id="fx-value" name="value" maxLength={160} autoComplete="off" /></Field>}
        <Field label={field === "report" ? "What's wrong with it?" : "How do you know? (optional)"} htmlFor="fx-note"><TextInput id="fx-note" name="note" maxLength={500} placeholder={field === "report" ? undefined : "For example: it's on the new flyer"} /></Field>
      </div>
    </EventForm>
  );
}
