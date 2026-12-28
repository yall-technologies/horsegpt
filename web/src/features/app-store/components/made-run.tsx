"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { deleteMadeEntry } from "../actions/made-entry-delete";
import { saveMadeEntry } from "../actions/made-entry-save";
import type { Block, Entry, HorseAnswer } from "../domain/blocks";
import { entryFrom, forChanging, rawFrom, type RawAnswers } from "../domain/made-entry";
import { MadeHistory } from "./made-history";
import { MadeParts } from "./made-parts";
import { useAppCall } from "./use-app-call";

/** A made app, running: fill in the boxes, save, and see what was saved before. */
export function MadeRun({ app, blocks, entries, horses }: { app: string; blocks: readonly Block[]; entries: readonly Entry[]; horses: readonly HorseAnswer[] }) {
  const router = useRouter();
  const top = useRef<HTMLFormElement>(null);
  const [raw, setRaw] = useState<RawAnswers>({});
  const [editing, setEditing] = useState<Entry | null>(null);
  const boxes = editing ? forChanging(blocks, horses, editing.data) : { blocks, horses };
  const [said, setSaid] = useState("");
  const { error, busy, run, setError } = useAppCall();
  const done = (words: string) => { setSaid(words); setRaw({}); setEditing(null); router.refresh(); };
  const save = () => {
    setSaid("");
    const { data, problem } = entryFrom(boxes.blocks, raw, boxes.horses);
    if (problem) setError(problem);
    else run(() => saveMadeEntry(app, editing?.id ?? null, data), () => done(editing ? "Changed." : "Saved."));
  };
  const change = (e: Entry) => { setRaw(rawFrom(e.data)); setEditing(e); setSaid(""); setError(null); top.current?.scrollIntoView({ block: "start" }); };
  const saveRow = (
    <div className="grid gap-2">
      {error && <p role="alert" className="error-box">{error}</p>}
      <p role="status" className="font-semibold text-ok empty:hidden">{said}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving" : editing ? "Save changes" : "Save"}</Button>
        {editing && <Button onClick={() => { setEditing(null); setRaw({}); setError(null); }}>Leave it as it was</Button>}
      </div>
    </div>
  );
  return (
    <form ref={top} className="grid grid-cols-1 gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <MadeParts blocks={boxes.blocks} raw={raw} horses={boxes.horses} entries={entries} put={(key, value) => setRaw((r) => ({ ...r, [key]: value }))} save={saveRow}
        history={<MadeHistory blocks={blocks} entries={entries} busy={busy} onChange={change} onDelete={(e) => run(() => deleteMadeEntry(app, e.id), () => done("Deleted."))} />} />
    </form>
  );
}
