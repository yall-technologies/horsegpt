"use client";
import { useActionState } from "react";
import { buttonClass } from "@core/ui";
import { eventAction, type EventState } from "./event-actions";

// Going / Interested buttons and the invite picker.
export function RsvpButtons({ event, mine }: { event: string; mine: "going" | "interested" | null }) {
  const [s, run, pending] = useActionState<EventState, FormData>(eventAction, {});
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="event" value={event} />
      {(["going", "interested"] as const).map((k) => (
        <button key={k} type="submit" name="do" value={mine === k ? "clear" : k} disabled={pending} aria-pressed={mine === k}
          className={buttonClass(mine === k ? "primary" : "secondary", "md")}>{k === "going" ? "Going" : "Interested"}</button>
      ))}
      {s.error ? <p role="alert" className="basis-full text-error">{s.error}</p> : s.done ? <p role="status" className="basis-full">{s.done}</p> : null}
    </form>
  );
}
export function InviteFriend({ event, friends }: { event: string; friends: { id: string; name: string }[] }) {
  const [s, run, pending] = useActionState<EventState, FormData>(eventAction, {});
  if (!friends.length) return null;
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="event" value={event} /><input type="hidden" name="do" value="invite" />
      <select name="friend" aria-label="Friend to invite" className="input min-h-12">{friends.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <button type="submit" disabled={pending} className={buttonClass("secondary", "md")}>Invite</button>
      {s.error ? <p role="alert" className="basis-full text-error">{s.error}</p> : s.done ? <p role="status" className="basis-full">{s.done}</p> : null}
    </form>
  );
}
