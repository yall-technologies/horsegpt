"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { tryOnceMoreAction } from "../../actions/try-once-more-action";

/** Puts a paper that ran out of tries back in line. It files itself, so there is nothing to type and nothing to wait for here. */
export function TryOnceMore({ uploadId }: { uploadId: string }) {
  const [said, act, busy] = useActionState(tryOnceMoreAction, null);
  return (
    <form action={act} className="grid justify-items-center gap-2">
      <input type="hidden" name="upload" value={uploadId} />
      {!said?.ok && <Button type="submit" variant="secondary" disabled={busy} aria-busy={busy}>Try once more</Button>}
      {said && <p role="status" className="text-[15px] text-muted">{said.message}</p>}
    </form>
  );
}
