"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { FormNote } from "@/components/care/fields";
import { saveToCareAction } from "../actions/save-to-care";
import type { FormResult } from "../domain/form";

// "Save to <horse>'s care records" under a hoof, saddle, body condition or gait look.
export function SaveCareForm({ reviewId, label, already }: { reviewId: string; label: string; already: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveToCareAction, already ? { ok: true, message: "Already on the horse's care records." } : null);
  const done = Boolean(result?.ok);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="review" value={reviewId} />
      {!done && <div><Button type="submit" variant="secondary" icon="file" disabled={pending}>{pending ? "Saving…" : label}</Button></div>}
      <FormNote result={result} />
    </form>
  );
}
