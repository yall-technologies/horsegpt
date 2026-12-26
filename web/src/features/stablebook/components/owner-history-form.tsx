"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { recordOwnerAction, type RecordOwnerResult } from "../actions/record-owner";
import { FIELD } from "../config/limits";

export function OwnerHistoryForm({ animalId }: { animalId: string }) {
  const [s, save, saving] = useActionState<RecordOwnerResult | null, FormData>(recordOwnerAction, null);
  return (
    <details className="rounded-[14px] border border-line bg-side">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Add an owner from the papers</summary>
      <form action={save} className="grid gap-3 p-4 pt-1 sm:grid-cols-2">
        <input type="hidden" name="animal" value={animalId} />
        <div className="field"><label htmlFor="paper-owner">Owner of record</label><input id="paper-owner" name="owner" className="input min-h-12" maxLength={FIELD.line} required /></div>
        <div className="field"><label htmlFor="paper-owner-since">Owner since</label><input id="paper-owner-since" name="since" type="date" className="input min-h-12" /></div>
        <p className="text-[15px] text-muted sm:col-span-2">Add the oldest owner first. Each one you add ends the one before it.</p>
        <Button type="submit" variant="primary" disabled={saving} className="max-sm:w-full sm:justify-self-start">{saving ? "Saving…" : "Add owner"}</Button>
      </form>
      {s && <p role={s.ok ? "status" : "alert"} className={`m-4 mt-0 ${s.ok ? "notice" : "error-box"}`}>{s.ok ? "Owner added." : s.error}</p>}
    </details>
  );
}
