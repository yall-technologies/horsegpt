"use client";
import { useId, useMemo, useState, type ChangeEvent } from "react";
import { Field, TextArea } from "@/components/care/fields";
import { CSV_FILE_MAX } from "../config/limits";
import { parseRaceCsv } from "../domain/race-csv";
import { CsvPreview } from "./csv-preview";

const EXAMPLE = "1, Sample Dancer, Sample Jockey, Sample Trainer, 5-2\n2, Sample Comet, Sample Rider, Sample Barn, 3-1";
const ROWS = 7;

/** The horses of a new race: typed, pasted or read from a CSV file. */
export function HorsesInput() {
  const [text, setText] = useState("");
  const [fileNote, setFileNote] = useState("");
  const read = useMemo(() => (text.trim() ? parseRaceCsv(text) : null), [text]);
  const id = useId();

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > CSV_FILE_MAX) { setFileNote("That file is too big for one race. Use a CSV with one line per horse."); return; }
    setFileNote(`Read ${file.name}.`);
    setText(await file.text());
  }

  return (
    <>
      <Field label="Horses in the race" htmlFor={`${id}-entries`} hint="One horse a line: program number, horse, jockey, trainer, program line. Paste from a spreadsheet, or pick a CSV file below.">
        <TextArea id={`${id}-entries`} name="entries" rows={ROWS} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE}
          aria-describedby={`${id}-entries-hint`} className="font-mono text-[15px]" />
      </Field>
      <div className="field">
        <label htmlFor={`${id}-file`}>Or read a CSV file</label>
        <input id={`${id}-file`} type="file" accept=".csv,text/csv,text/plain" onChange={onFile} className="min-h-12 max-w-full text-[15px]" />
        {fileNote && <p className="hint long-text" role="status">{fileNote}</p>}
      </div>
      {read && <CsvPreview read={read} />}
    </>
  );
}
