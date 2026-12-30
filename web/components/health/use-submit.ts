"use client";
import { useState, useTransition, type FormEvent } from "react";

export type Result = { ok: boolean; message: string; ask?: boolean; warn?: true; lines?: string[] } | null;

// Runs a server action from a form without React's automatic form reset: what the member typed stays when the
// answer is "not saved" (a typo, a bad number, no signal), and the form empties only after a save.
export function useSubmit(run: (fd: FormData) => Promise<Result>, onOk?: (r: { ok: boolean; message: string }) => void) {
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
    start(async () => {
      let r: Result;
      try { r = await run(fd); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }; }
      setResult(r);
      if (r?.ok) { form.reset(); onOk?.(r); }
    });
  };
  return { result, pending, onSubmit };
}
