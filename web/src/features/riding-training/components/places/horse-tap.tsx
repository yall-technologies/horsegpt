"use client";
import { useActionState } from "react";
import { FormNote } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { assignHorseAction } from "../../actions/assign-horse";
import type { FormResult } from "../../data/action-shared";

/** One tap on a horse's name puts that horse on the ride. */
export function HorseTap({ logId, ride, horses }: { logId: string; ride: string; horses: { id: string; name: string }[] }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, f) => {
    try { return await assignHorseAction(prev, f); } catch { return { ok: false, message: "No signal. Nothing was saved: try again." }; }
  }, null);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="logId" value={logId} />
      <div role="group" aria-label={`Horse for ${ride}`} className="flex flex-wrap gap-2">
        {horses.map((h) => <Button key={h.id} type="submit" name="horse" value={h.id} size="sm" disabled={pending}>{h.name}</Button>)}
      </div>
      <FormNote result={result} />
    </form>
  );
}
