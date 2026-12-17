"use client";
import { useActionState } from "react";
import type { ActionResult } from "@/components/community/action-form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";

// One correction in the admin queue: keep the fact, use a value, or reject.
export function ResolveForm({ dispute, proposed, action }: { dispute: string; proposed: string | null; action: (p: ActionResult, f: FormData) => Promise<ActionResult> }) {
  const [result, run, pending] = useActionState(action, null);
  if (result?.ok) return <p role="status" className="flex items-center gap-2 font-semibold"><Icon name="check" className="text-ok" />{result.message}</p>;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="dispute" value={dispute} />
      <label className="grid gap-1">
        <span className="font-semibold">Corrected value</span>
        <input name="value" defaultValue={proposed ?? ""} maxLength={1000} className="min-h-12 rounded-[10px] border border-line bg-card px-3" />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">Note <span className="font-normal text-muted">(shown with the fact)</span></span>
        <input name="note" maxLength={1000} className="min-h-12 rounded-[10px] border border-line bg-card px-3" />
      </label>
      {result && !result.ok && <p role="alert" className="font-semibold text-error">{result.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="outcome" value="corrected" variant="primary" disabled={pending}>Use this value</Button>
        <Button type="submit" name="outcome" value="upheld" disabled={pending}>Keep the fact</Button>
        <Button type="submit" name="outcome" value="rejected" disabled={pending}>Reject suggestion</Button>
      </div>
    </form>
  );
}
