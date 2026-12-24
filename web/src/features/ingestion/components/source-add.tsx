"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { addSource } from "../actions/add-source";

export function SourceAdd() {
  const [s, run, pending] = useActionState(addSource, {});
  return (
    <form action={run} className="grid gap-2 rounded-[12px] border border-line bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div className="field"><label htmlFor="source-name">Site name</label><input id="source-name" name="name" className="input" required minLength={2} maxLength={120} /></div>
      <div className="field"><label htmlFor="source-host">Web address</label><input id="source-host" name="host" className="input" required maxLength={200} placeholder="example.com" autoCapitalize="none" /></div>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Add site"}</Button>
      {s.error && <p role="alert" className="error-box sm:col-span-3">{s.error}</p>}
      {s.done && <p role="status" className="font-semibold text-ok sm:col-span-3">{s.done}</p>}
    </form>
  );
}
