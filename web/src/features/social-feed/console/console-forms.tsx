"use client";
import { useActionState } from "react";
import { Button, cx } from "@core/ui";
import { TextArea, TextInput } from "../community/bits";
import { POST_DEFAULTS, type PostDefault } from "../config/fields";
import { scheduleAction, type ConsoleState } from "./console-actions";

// Write a post now, have it go up later. Who sees it starts at my usual choice.
export function ScheduleForm({ audience, maxChars }: { audience: PostDefault; maxChars: number }) {
  const [s, action, pending] = useActionState<ConsoleState, FormData>(scheduleAction, {});
  return (
    <form action={action} className="grid gap-4" aria-label="Schedule a post" key={s.done ? "sent" : "new"}>
      <TextArea name="body" label="Post" required maxLength={maxChars} rows={5} />
      <TextInput name="post_at" label="Post at" type="datetime-local" required />
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who sees it</legend>
        {POST_DEFAULTS.map((p) => (
          <label key={p.value} className="flex min-h-12 items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft">
            <input type="radio" name="audience" value={p.value} defaultChecked={audience === p.value} className="size-5 accent-teal" />{p.label}
          </label>
        ))}
      </fieldset>
      <Button type="submit" variant="primary" icon="clock" disabled={pending} className="justify-self-start">{pending ? "Scheduling…" : "Schedule"}</Button>
      <p role={s.error ? "alert" : "status"} className={cx("text-[14.5px] empty:hidden", s.error ? "text-error" : "font-semibold text-ok")}>{s.error ?? (s.done ? "Scheduled. It goes up at that time." : "")}</p>
    </form>
  );
}
