"use client";
import { useActionState } from "react";
import { DynamicFields, EntityShell } from "@core/ui";
import { Button } from "@core/ui/button";
import { saveEntryAction, type SaveResult } from "../actions/save-entry";

export function EntryForm({
  horseUuid, horseName, showId, orgUuid, cartCount, papers,
}: {
  horseUuid: string; horseName: string; showId: string; orgUuid: string | null;
  cartCount: number; papers: { kind: string; status: string }[];
}) {
  const [state, action] = useActionState(saveEntryAction, null as SaveResult | null);
  return (
    <EntityShell entityType="entry_run_result" entityUuid={horseUuid} scopeOrgUuid={orgUuid} title={horseName} role="Horse" claimed={false}>
      <p className="text-[15px] text-muted">Multi-horse cart: {cartCount} horses.</p>
      <ul className="grid gap-2">
        {papers.map((paper) => (
          <li key={paper.kind} className="text-[15px]">{paper.kind}: {paper.status}</li>
        ))}
      </ul>
      <form action={action} className="grid gap-3">
        <input type="hidden" name="showId" value={showId} />
        <input type="hidden" name="horseUuid" value={horseUuid} />
        <input type="hidden" name="idempotencyKey" value={`${showId}:${horseUuid}`} />
        <label className="grid gap-1 text-[15px]">Class
          <input name="classLabel" className="min-h-12 rounded-[12px] border border-line px-3" required />
        </label>
        <label className="grid gap-1 text-[15px]">Sidepot
          <input name="sidepot" className="min-h-12 rounded-[12px] border border-line px-3" />
        </label>
        <Button type="submit">Save entry</Button>
      </form>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
      <DynamicFields entityType="entry_run_result" entityUuid={horseUuid} scopeOrgUuid={orgUuid} />
    </EntityShell>
  );
}
