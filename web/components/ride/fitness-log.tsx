"use client";
import { useActionState } from "react";
import type { FormResult } from "@/app/(app)/ride/actions";
import { logFitnessAction } from "@/app/(app)/ride/actions-plans";
import { FormNote } from "@/components/care/fields";
import { Button } from "@core/ui/button";

export function FitnessLog({ program, day, label, done }: { program: string; day: number; label: string; done?: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (p, fd) => {
    try { return await logFitnessAction(p, fd); } catch { return { ok: false, message: "No signal. Nothing was saved: try again." }; }
  }, null);
  if (result?.ok) return <FormNote result={result} />;
  if (done) return null;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="program" value={program} />
      <input type="hidden" name="day" value={day} />
      <Button type="submit" variant="primary" size="sm" icon="check" disabled={pending}>{pending ? "Saving…" : <>I did this today<span className="sr-only">: {label}</span></>}</Button>
      {result && <FormNote result={result} />}
    </form>
  );
}
