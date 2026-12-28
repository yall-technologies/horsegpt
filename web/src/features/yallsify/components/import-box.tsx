"use client";
import { startTransition, useActionState, type FormEvent } from "react";
import { TextField, TickField } from "@core/desk/fields";
import { orLost } from "@core/desk/lost";
import { TRY_AGAIN } from "@core/desk/words";
import { Button } from "@core/ui/button";
import { readOldPage } from "../actions/read-old-page";
import type { Site } from "../domain/site";
import { FoundParts } from "./found-parts";

/** Type an old website's address, look at the words found there, and tick the ones to keep. */
export function ImportBox({ site }: { site: Site }) {
  const [said, run, busy] = useActionState(orLost(readOldPage, { ok: false, message: TRY_AGAIN }), null);
  // Sent by hand, so the address typed stays in its box when the page couldn't be read.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-muted">Type the address of one page. You see its words first, and nothing is added until you say so. Pictures stay behind. Save your changes below before you start.</p>
      <form action={run} onSubmit={onSubmit} aria-busy={busy} className="grid gap-3">
        <input type="hidden" name="site" value={site.id} />
        <TextField name="address" label="Address of your old website" placeholder="www.your-old-website.com" required />
        <TickField name="mine" label="This is my website and I may use its words" />
        <Button type="submit" variant="secondary" disabled={busy} className="justify-self-start">{busy ? "Reading…" : "Read this page"}</Button>
        <p role="alert" className="error-box empty:hidden">{said && !said.ok ? said.message : null}</p>
      </form>
      {said?.ok && <FoundParts site={site} from={said.from} page={said.page} />}
    </div>
  );
}
