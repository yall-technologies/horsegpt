"use client";
import { useId, useState } from "react";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { editHaulAction } from "../actions/edit-haul";
import type { FormResult } from "../domain/form";
import { HaulFields, type HaulValues } from "./haul-fields";

// The form is only built once opened, so its labels don't double the ones on "Post a haul".
export function HaulEditPost({ postId, today, values }: { postId: string; today: string; values: HaulValues }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(editHaulAction, null);
  const [open, setOpen] = useState(false);
  const prefix = useId();
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Edit post</summary>
      {open && (
        <form action={run} onSubmit={onSubmit} className="mt-2 grid gap-4">
          <input type="hidden" name="post" value={postId} />
          <HaulFields today={today} initial={values} prefix={prefix} />
          <Note result={s} />
          <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Save changes</Submit>
        </form>
      )}
    </details>
  );
}
