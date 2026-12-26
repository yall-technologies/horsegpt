"use client";
import { useId, useState } from "react";
import { DeskForm } from "@core/desk/desk-form";
import { importPeople } from "../actions/import-people";
import { readRows } from "../domain/read-rows";
import { ImportPreview } from "./import-preview";

// A form sent to the server can carry about this many characters.
const SEND_MAX = 900_000;
const PASTE_ROWS = 6;

/** Reads the file or the pasted rows here on the phone, shows them, then sends them. */
export function ImportBox({ page, most }: { page: string; most: number }) {
  const [text, setText] = useState(""), [problem, setProblem] = useState(""), file = useId(), box = useId();
  const rows = readRows(text), json = JSON.stringify(rows);
  const read = (picked: File | undefined) => {
    setProblem("");
    picked?.text().then(setText, () => setProblem("That file didn't open. Pick it again."));
  };
  const tooMany = rows.length > most ? `That's more than ${most.toLocaleString("en-US")} rows. Split it into smaller files.` : json.length > SEND_MAX ? "That's too much to send at once. Split it into smaller files." : "";
  return (
    <div className="grid gap-4">
      <div className="field"><label htmlFor={file}>Pick a .csv file</label><input id={file} type="file" accept=".csv,.tsv,.txt,text/csv" onChange={(e) => read(e.target.files?.[0])} className="input min-h-12" /></div>
      <div className="field"><label htmlFor={box}>Or paste your rows here</label><textarea id={box} rows={PASTE_ROWS} value={text} onChange={(e) => setText(e.target.value)} className="input" /></div>
      {problem && <p role="alert" className="error-box">{problem}</p>}
      {rows.length > 0 && <ImportPreview rows={rows} />}
      {tooMany && <p role="alert" className="error-box">{tooMany}</p>}
      {rows.length > 0 && !tooMany && <DeskForm action={importPeople} submit="Bring them in" hidden={{ page, rows: json }} keep />}
    </div>
  );
}
