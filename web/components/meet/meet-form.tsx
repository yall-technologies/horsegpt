"use client";
import { useActionState, useId } from "react";
import { meetDeleteAction, meetSetAction } from "@/app/(app)/meet/actions";
import type { FormState } from "@/app/(app)/groups/actions";
import { LOOKING_FOR, MEET_ABOUT_MAX } from "@/lib/groups-core";
import { Button } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";

// Switch Meet on with a short card, or save changes. Off by default; nothing shows until you switch it on.
export function MeetForm({ initial, on }: {
  initial: { about: string | null; looking_for: string[] | null; disciplines: string | null; state: string | null }; on: boolean;
}) {
  const [s, run, pending] = useActionState<FormState, FormData>(meetSetAction, {});
  const id = useId();
  const looking = initial.looking_for?.length ? initial.looking_for : ["riding_buddy"];
  return (
    <form action={run} className="grid gap-4">
      <input type="hidden" name="on" value="1" />
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Looking for</legend>
        <div className="flex flex-wrap gap-2">
          {LOOKING_FOR.map((l) => (
            <label key={l.value} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="checkbox" name="looking_for" value={l.value} defaultChecked={looking.includes(l.value)} className="h-5 w-5 accent-[var(--color-teal)]" />{l.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-about`}>About you</label>
        <textarea id={`${id}-about`} name="about" rows={3} maxLength={MEET_ABOUT_MAX} defaultValue={initial.about ?? ""} className="input resize-y py-3"
          placeholder="What you ride, where, and what you'd like to do" aria-describedby={`${id}-about-h`} />
        <p id={`${id}-about-h`} className="hint">Don&rsquo;t put your phone number, email or address here.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <div className="field">
          <label htmlFor={`${id}-disc`}>What you ride (optional)</label>
          <input id={`${id}-disc`} name="disciplines" maxLength={120} defaultValue={initial.disciplines ?? ""} className="input" placeholder="Barrels, trail, dressage" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-state`}>State</label>
          <input id={`${id}-state`} name="state" maxLength={2} defaultValue={initial.state ?? ""} className="input uppercase" placeholder="UT" />
        </div>
      </div>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : on ? "Save changes" : "Switch on Meet"}
      </Button>
    </form>
  );
}

export function MeetOffForm({ label = "Switch off Meet and hide my card" }: { label?: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(meetSetAction, {});
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="on" value="0" />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <Button type="submit" disabled={pending} className="justify-self-start">{pending ? "Switching off…" : label}</Button>
    </form>
  );
}

export function MeetDeleteForm() {
  const [s, run, pending] = useActionState<FormState, FormData>(meetDeleteAction, {});
  return (
    <form action={run} className="grid gap-2">
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <ConfirmButton label="Delete my card" confirmLabel="Tap again to delete" disabled={pending} className={buttonClass("danger", "md", "justify-self-start")} />
    </form>
  );
}
