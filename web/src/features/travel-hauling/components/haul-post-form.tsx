"use client";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { postHaulAction } from "../actions/post-haul";
import type { FormResult } from "../domain/form";
import { HaulFields } from "./haul-fields";

// Post "I have room" or "I need a ride".
export function HaulPostForm({ today }: { today: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(postHaulAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-4" key={s?.ok ? s.id : "form"}>
      <HaulFields today={today} />
      <Note result={s} />
      <Submit pending={pending} busy="Posting…" icon="send" className="justify-self-start">Post it</Submit>
    </form>
  );
}
