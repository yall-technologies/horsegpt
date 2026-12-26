"use client";
import { useActionState } from "react";
import { Said as Answer } from "@features/my-horses";
import { Button } from "@core/ui";
import { stopPapers } from "../actions/stop-papers";
import type { Said } from "../domain/papers";

/** Stays on the page after stopping, so the answer is still there when the sheet is gone. */
export function PaperStop({ paperId }: { paperId: string | null }) {
  const [s, stop, stopping] = useActionState<Said, FormData>(stopPapers, null);
  return (
    <div className="grid gap-3">
      <Answer s={s} />
      {paperId && <form action={stop}><input type="hidden" name="paper" value={paperId} /><Button type="submit" disabled={stopping}>Stop these papers</Button></form>}
    </div>
  );
}
