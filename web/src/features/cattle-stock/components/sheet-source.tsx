"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { Field, TextArea } from "@/components/care/fields";
import { readSheetAction } from "../actions/read-sheet";
import { readSheet, type SheetRecord } from "../domain/sheet";
import { shrinkPhoto } from "./shrink-photo";

const LOST = "No signal, or the server didn't answer. Try again.";
const SAMPLE = "tag,kind,sex,color,born,weight,notes\nA101,Cattle,Steer,Black,3/14/2025,520,Sample line\nA102,Cattle,Heifer,Red,2025-03,480,\n";
const BOX_ROWS = 6;

// Where the list comes from: a file, pasted lines, or a photo of a tally sheet.
export function SheetSource({ photo, primary, onRead }: { photo: boolean; primary: boolean; onRead: (records: SheetRecord[], headings: boolean) => void }) {
  const [text, setText] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  const take = (raw: string) => {
    const got = readSheet(raw);
    setProblem(got.records.length ? "" : "There are no animals in that. Check the file or the lines.");
    onRead(got.records, got.headings);
  };
  const file = async (f: File | undefined) => { if (f) try { take(await f.text()); } catch { setProblem("That file couldn't be opened."); } };
  const picture = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setProblem("");
    try {
      const form = new FormData();
      form.set("photo", await shrinkPhoto(f));
      const got = await readSheetAction(form);
      if ("error" in got) setProblem(got.error); else onRead(got.rows, true);
    } catch { setProblem(LOST); }
    setBusy(false);
  };
  return (
    <div className="grid gap-4">
      <Field label="Choose a .csv file" htmlFor="sheet-file"><input id="sheet-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="min-h-11 max-w-full" onChange={(e) => { void file(e.target.files?.[0]); e.target.value = ""; }} /></Field>
      <Field label="Or paste the list" htmlFor="sheet-text" hint="One animal a line. With no headings, the first column is read as the tag and the rest is left out.">
        <TextArea id="sheet-text" rows={BOX_ROWS} value={text} onChange={(e) => setText(e.target.value)} aria-describedby="sheet-text-hint" />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={primary ? "primary" : "secondary"} onClick={() => take(text)} disabled={!text.trim()}>Read the list</Button>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`} download="sample-stock.csv" className="inline-flex min-h-11 items-center underline">Get a sample file</a>
      </div>
      {photo && (
        <Field label="Or take a photo of a tally sheet" htmlFor="sheet-photo">
          <input id="sheet-photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" className="min-h-11 max-w-full" disabled={busy} onChange={(e) => { void picture(e.target.files?.[0]); e.target.value = ""; }} />
        </Field>
      )}
      {busy && <p role="status">Reading the sheet…</p>}
      {problem && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">{problem}</p>}
    </div>
  );
}
