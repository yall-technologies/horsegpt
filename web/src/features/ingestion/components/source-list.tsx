"use client";
import { useState } from "react";
import { pickSources, type SourceRow } from "../domain/source-row";
import { SourceSwitch } from "./source-switch";

/** The outside sources, with a box to find one. */
export function SourceList({ rows }: { rows: SourceRow[] }) {
  const [words, setWords] = useState("");
  const shown = pickSources(rows, words);
  return (
    <>
      <div className="field">
        <label htmlFor="source-find">Find a source</label>
        <input id="source-find" type="search" className="input" value={words} onChange={(e) => setWords(e.target.value)} />
      </div>
      <p role="status" className="text-[14px] text-muted">{shown.length} of {rows.length} sources</p>
      <ul className="grid gap-2">{shown.map((r) => <SourceSwitch key={r.id} row={r} />)}</ul>
    </>
  );
}
