"use client";
import { Field, SaveForm } from "@core/ui";
import { addReminderAction } from "../actions/add-reminder";

export function ActionCards() {
  return (
    <SaveForm title="Add a reminder" action={addReminderAction} saved="Reminder saved." failed="That reminder didn't save. Try again." submit="Add reminder">
      <Field label="Remind me about"><input className="input" name="title" placeholder="Coggins is due" required /></Field>
      <Field label="Send it by">
        <select className="input" name="channel" defaultValue="push" required>
          <option value="push">App notification</option>
          <option value="sms">Text</option>
          <option value="email">Email</option>
        </select>
      </Field>
    </SaveForm>
  );
}
