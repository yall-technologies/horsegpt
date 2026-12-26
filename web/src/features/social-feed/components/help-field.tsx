"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { helpDescribe } from "../actions/help-describe";
import { helpWrite } from "../actions/help-write";
import type { usePostFiles } from "./use-post-files";

type Job = "write" | "tidy" | "describe";

/** AI help while writing a post. What it writes lands in the boxes, to be read and changed before anything is sent. */
export function HelpField({ body, photos, onBody }: { body: string; photos: ReturnType<typeof usePostFiles>; onBody: (t: string) => void }) {
  const [busy, setBusy] = useState<Job | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [before, setBefore] = useState<string | null>(null);
  const bare = photos.files.filter((f) => f.file && !f.video && !f.alt);
  async function run(job: Job, work: () => Promise<string | null>) {
    setBusy(job); setSaid(null);
    setSaid(await work().catch(() => "The AI didn't answer. Try again in a minute."));
    setBusy(null);
  }
  const words = (job: "write" | "tidy") => run(job, async () => { const r = await helpWrite(job, body); if (!r.ok) return r.error; setBefore(body); onBody(r.text); return "Read it and change anything that isn't right."; });
  const describe = () => run("describe", async () => {
    for (const f of bare) { const form = new FormData(); if (f.file) form.set("photo", f.file); const r = await helpDescribe(form); if (!r.ok) return r.error; photos.say(f.key, { alt: r.text }); }
    return "Read what it says about each photo.";
  });
  return (
    <div role="group" aria-label="AI help" className="grid gap-2 rounded-[14px] border border-line bg-side p-3.5">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="sparkles" disabled={!body.trim() || busy !== null} onClick={() => void words("write")}>{busy === "write" ? "Writing…" : "Write it from my notes"}</Button>
        <Button size="sm" disabled={!body.trim() || busy !== null} onClick={() => void words("tidy")}>{busy === "tidy" ? "Fixing…" : "Fix my spelling"}</Button>
        {bare.length > 0 && <Button size="sm" disabled={busy !== null} onClick={() => void describe()}>{busy === "describe" ? "Looking…" : "Describe my photos"}</Button>}
        {before !== null && <Button size="sm" variant="ghost" onClick={() => { onBody(before); setBefore(null); setSaid(null); }}>Put my words back</Button>}
      </div>
      {said && <p role="status" className="text-[15px]">{said}</p>}
    </div>
  );
}
