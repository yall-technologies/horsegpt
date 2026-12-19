"use client";
import { useActionState, useState } from "react";
import { Button, cx } from "@core/ui";
import { TextArea, TextInput } from "../community/bits";
import { addEpisodeAction, goLiveAction, joinCommunityAction, newCommunityAction, type LiveState } from "./live-actions";

function Said({ s, done }: { s: LiveState; done: string }) {
  return <p role={s.error ? "alert" : "status"} className={cx("text-[14.5px] empty:hidden", s.error ? "text-error" : "font-semibold text-ok")}>{s.error ?? (s.done ? done : "")}</p>;
}

// Go live now or schedule it. The watch address comes from the streaming service the host already uses.
export function GoLiveForm() {
  const [s, action, pending] = useActionState<LiveState, FormData>(goLiveAction, {});
  const [later, setLater] = useState(false);
  return (
    <form action={action} className="grid gap-4" aria-label="Go live">
      <TextInput name="title" label="Title" required minLength={2} maxLength={120} placeholder="Morning ride at the arena" />
      <TextArea name="about" label="About (optional)" maxLength={1000} rows={3} />
      <TextInput name="playback_url" label="Watch address" type="url" inputMode="url" pattern="https://.*" hint="Paste the https:// link from your streaming service." placeholder="https://" />
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">When</legend>
        {[["now", "Now"], ["later", "Later"]].map(([v, l]) => (
          <label key={v} className="flex min-h-12 items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft">
            <input type="radio" name="when" value={v} defaultChecked={v === "now"} onChange={() => setLater(v === "later")} className="size-5 accent-teal" />{l}
          </label>
        ))}
      </fieldset>
      {later && <TextInput name="starts_at" label="Starts at" type="datetime-local" required />}
      <Button type="submit" variant="primary" icon="play" disabled={pending} className="justify-self-start">{pending ? "Starting…" : later ? "Schedule it" : "Go live"}</Button>
      <Said s={s} done="Saved." />
    </form>
  );
}

export function EpisodeForm() {
  const [s, action, pending] = useActionState<LiveState, FormData>(addEpisodeAction, {});
  return (
    <form action={action} className="grid gap-4" aria-label="Add a podcast episode">
      <TextInput name="show_title" label="Show name" required minLength={2} maxLength={120} />
      <TextInput name="title" label="Episode title" required minLength={2} maxLength={160} />
      <TextArea name="about" label="About (optional)" maxLength={2000} rows={3} />
      <TextInput name="audio_url" label="Audio address" type="url" inputMode="url" pattern="https://.*" required hint="The https:// link to the episode's audio file." placeholder="https://" />
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Adding…" : "Add episode"}</Button>
      <Said s={s} done="Episode added." />
    </form>
  );
}

export function CommunityForm() {
  const [s, action, pending] = useActionState<LiveState, FormData>(newCommunityAction, {});
  return (
    <form action={action} className="grid gap-4" aria-label="Start a community">
      <TextInput name="name" label="Name" required minLength={2} maxLength={120} placeholder="Barrel Futurity Riders" />
      <TextArea name="about" label="About (optional)" maxLength={2000} rows={3} />
      <TextInput name="price_ref" label="Paid plan id (optional)" maxLength={120} hint="Leave empty for a free community. For a paid one, use the product id from Plans and Billing." />
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Starting…" : "Start community"}</Button>
      <Said s={s} done="Community started." />
    </form>
  );
}

export function JoinButton({ id, joined, paid }: { id: string; joined: boolean; paid: boolean }) {
  const [s, action, pending] = useActionState<LiveState, FormData>(joinCommunityAction, {});
  return (
    <form action={action} className="grid gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="join" value={joined ? "0" : "1"} />
      <Button type="submit" size="sm" variant={joined ? "secondary" : "primary"} disabled={pending} className="justify-self-start">
        {pending ? "One moment…" : joined ? "Leave" : paid ? "Join (paid)" : "Join"}
      </Button>
      <Said s={s} done={joined ? "Joined." : "Left."} />
    </form>
  );
}
