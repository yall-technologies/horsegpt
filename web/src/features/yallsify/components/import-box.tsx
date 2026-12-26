"use client";
import { useActionState } from "react";
import { TextField, TickField } from "@core/desk/fields";
import { Button } from "@core/ui/button";
import { readOldPage } from "../actions/read-old-page";
import { FoundParts } from "./found-parts";

/** Type an old website's address, look at the words found there, and tick the ones to keep. */
export function ImportBox({ site, slug }: { site: string; slug: string }) {
  const [said, run, busy] = useActionState(readOldPage, null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-muted">Type the address of one page. You see its words first, and nothing is added until you say so. Pictures stay behind. Save your changes below before you start.</p>
      <form action={run} aria-busy={busy} className="grid gap-3">
        <input type="hidden" name="site" value={site} />
        <TextField name="address" label="Address of your old website" placeholder="www.your-old-website.com" required />
        <TickField name="mine" label="This is my website and I may use its words" />
        <Button type="submit" variant="secondary" disabled={busy} className="justify-self-start">{busy ? "Reading…" : "Read this page"}</Button>
        <p role="alert" className="error-box empty:hidden">{said && !said.ok ? said.message : null}</p>
      </form>
      {said?.ok && <FoundParts slug={slug} from={said.from} page={said.page} />}
    </div>
  );
}
