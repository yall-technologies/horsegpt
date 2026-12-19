"use client";
import { useActionState, type ReactNode } from "react";
import { buttonClass } from "@core/ui";
import { answersAction, groupAdminAction, plusPostAction, type PlusState } from "./plus-actions";
import type { Channel, Question } from "./plus-data";

// Client forms for W37: post with a channel or anonymously, answer join questions, and one admin form shell.
function Said({ s }: { s: PlusState }) {
  return s.error ? <p role="alert" className="error-box">{s.error}</p> : s.done ? <p role="status" className="font-semibold">{s.done}</p> : null;
}
const keys = (group: string, slug: string) => <><input type="hidden" name="group" value={group} /><input type="hidden" name="slug" value={slug} /></>;

export function PlusPostForm({ group, slug, channels, anonymous, max }: { group: string; slug: string; channels: Channel[]; anonymous: boolean; max: number }) {
  const [s, run, pending] = useActionState<PlusState, FormData>(plusPostAction, {});
  return (
    <form action={run} className="grid gap-2">
      {keys(group, slug)}<Said s={s} />
      <textarea name="body" rows={3} maxLength={max} required aria-label="Write a post" className="input py-3 text-[16.5px]" />
      {channels.length > 0 && (
        <label className="grid gap-1 font-semibold">Channel
          <select name="channel" defaultValue="" className="input min-h-12"><option value="">General</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
      )}
      {anonymous && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="anonymous" value="1" className="size-5 accent-teal" />Post without my name (admins still see it)</label>}
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>Post</button>
    </form>
  );
}

export function AnswersForm({ group, slug, questions, ask }: { group: string; slug: string; questions: Question[]; ask: boolean }) {
  const [s, run, pending] = useActionState<PlusState, FormData>(answersAction, {});
  return (
    <form action={run} className="grid gap-3">
      {keys(group, slug)}{ask && <input type="hidden" name="ask" value="1" />}<Said s={s} />
      {questions.map((q) => (
        <label key={q.id} className="grid gap-1 font-semibold">{q.question}{q.required ? "" : " (optional)"}
          <textarea name={`q_${q.id}`} rows={2} required={q.required} className="input font-normal" />
        </label>
      ))}
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>{ask ? "Answer and ask to join" : "Send answers"}</button>
    </form>
  );
}

export function AdminForm({ group, slug, what, label, children, danger }: { group: string; slug: string; what: string; label: string; children?: ReactNode; danger?: boolean }) {
  const [s, run, pending] = useActionState<PlusState, FormData>(groupAdminAction, {});
  return (
    <form action={run} className="grid gap-2">
      {keys(group, slug)}<input type="hidden" name="do" value={what} />{children}<Said s={s} />
      <button type="submit" disabled={pending} className={danger ? "min-h-12 justify-self-start px-2 font-semibold text-error" : buttonClass("secondary", "md", "justify-self-start")}>{label}</button>
    </form>
  );
}
