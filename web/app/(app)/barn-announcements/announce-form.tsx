"use client";
import { useActionState, useEffect, useId, useRef } from "react";
import { ANNOUNCE_BODY_MAX, ANNOUNCE_TITLE_MAX, BARN_AUDIENCES as AUDIENCES, Status, type GroupFormState as FormState } from "@features/social-feed";
import { Button } from "@core/ui";
import { announceAction } from "./actions";

// Barn announcement form (Barn Manager's; it moves into that app in Phase 4).
export function AnnounceForm({ barns, barn }: { barns: { barn_id: string; name: string; clients: number; staff: number }[]; barn: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(announceAction, {});
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => {
    if (s.done) form.current?.reset();
  }, [s]);
  return (
    <form ref={form} action={run} className="grid gap-4">
      {barns.length > 1 ? (
        <div className="field">
          <label htmlFor={`${id}-barn`}>Barn</label>
          <select id={`${id}-barn`} name="barn" defaultValue={barn} className="input">
            {barns.map((b) => <option key={b.barn_id} value={b.barn_id}>{b.name}</option>)}
          </select>
        </div>
      ) : <input type="hidden" name="barn" value={barns[0]?.barn_id ?? ""} />}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who is it for?</legend>
        <div className="flex flex-wrap gap-2">
          {AUDIENCES.map((a) => (
            <label key={a.value} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="radio" name="audience" value={a.value} defaultChecked={a.value === "everyone"} className="h-5 w-5 accent-[var(--color-teal)]" />{a.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-title`}>Title</label>
        <input id={`${id}-title`} name="title" required maxLength={ANNOUNCE_TITLE_MAX} className="input" placeholder="Farrier on Tuesday" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-body`}>Message</label>
        <textarea id={`${id}-body`} name="body" required rows={4} maxLength={ANNOUNCE_BODY_MAX} defaultValue={s.text ?? ""} key={s.text ?? "fresh"}
          className="input resize-y py-3" />
      </div>
      <Status s={s} />
      <Button type="submit" variant="primary" icon="send" disabled={pending} className="justify-self-start">{pending ? "Sending…" : "Send announcement"}</Button>
    </form>
  );
}
