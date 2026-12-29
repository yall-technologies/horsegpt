"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Select } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge, Button } from "@core/ui";
import { snoozeAlertAction } from "../actions/snooze-alert";
import { dismissAction } from "../actions/dismiss-reminder";
import { waitWords } from "../domain/alert-choices";
import { itemHref } from "../domain/item-href";
import { DoneButton } from "./item-buttons";

/** An alert that went off: do the thing, be told again later, or dismiss it. Snoozing never moves the date itself. */
export function ReminderRow({ id, kind, title, when, eventId, plannedAt, snoozeMinutes }: {
  id: string; kind: string; title: string; when: string; eventId: string | null; plannedAt: string | null; snoozeMinutes: number[];
}) {
  const [r, dismiss, dismissing] = useActionState(dismissAction, null);
  const [s, snooze, snoozing] = useActionState(snoozeAlertAction, null);
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2"><Badge tone="teal">{kind}</Badge><span className="text-[15px] text-muted">{when}</span></div>
      <p className="font-semibold long-text">{eventId ? <Link href={itemHref(eventId, plannedAt)}>{title}</Link> : title}</p>
      <div className="flex flex-wrap items-center gap-2">
        {eventId && plannedAt && <DoneButton id={eventId} at={plannedAt} title={title} />}
        <form action={snooze} className="flex items-center gap-2">
          <input type="hidden" name="id" value={id} />
          <Select name="wait" aria-label={`Remind me again: ${title}`} defaultValue={String(snoozeMinutes[0] ?? "tomorrow")} className="w-auto">
            {snoozeMinutes.map((m) => <option key={m} value={m}>In {waitWords(m)}</option>)}
            <option value="tomorrow">Tomorrow morning</option><option value="week">In a week</option>
          </Select>
          <Button type="submit" size="sm" icon="clock" disabled={snoozing}>Snooze</Button>
        </form>
        <form action={dismiss}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" size="sm" variant="ghost" disabled={dismissing} aria-label={`Dismiss: ${title}`}>Dismiss</Button>
        </form>
      </div>
      <Note r={r ?? s} />
    </li>
  );
}
