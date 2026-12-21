"use client";
import { useState } from "react";
import { Button, Card } from "@core/ui";
import { parsePlainPaper, needsAiFallback } from "../domain/parse-plain";
import { secondCheck } from "../domain/second-check";
import { matchCsvColumns, farmExportRows } from "../domain/csv-match";
import { webpThumbPath } from "../domain/exif-strip";
import { cogginsCascadeTargets, registrationCascadeTargets } from "../domain/cascade";
import { LIST } from "../config/limits";

type Props = {
  farmRows?: Record<string, string>[];
  existingFields?: Record<string, string>;
};

export function PaperWorkbench({ farmRows = [], existingFields = {} }: Props) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [note, setNote] = useState("Paste paper text, then read it.");
  function readPaper() {
    const fields = parsePlainPaper(text);
    const left = Object.fromEntries(fields.map((f) => [f.key, f.value]));
    const conflicts = secondCheck(left, existingFields);
    const headers = fields.length > 0 ? fields.map((f) => f.key) : text.split(/\r?\n/)[0]?.split(",").filter(Boolean) ?? [];
    const csv = matchCsvColumns(headers);
    const fallback = needsAiFallback(text, LIST.rows);
    const thumb = fileName.trim() ? ` Thumb ${webpThumbPath(fileName.trim())}.` : "";
    setNote(`${fields.length} fields. ${conflicts.length} checker questions. CSV maps ${csv[0]?.target ?? "none"}. AI fallback: ${fallback ? "yes" : "no"}.${thumb} Cascades ${cogginsCascadeTargets().length + registrationCascadeTargets().length}.`);
  }
  function exportFarm() {
    if (farmRows.length === 0) {
      setNote("No horses on file to export.");
      return;
    }
    setNote(farmExportRows(farmRows).trim());
  }
  return (
    <Card>
      <label className="grid gap-1 text-ink">
        Paper text
        <textarea className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <label className="mt-2 grid gap-1 text-ink">
        Source file name (optional)
        <input className="input min-h-12" value={fileName} onChange={(e) => setFileName(e.target.value)} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="primary" onClick={readPaper}>Read paper</Button>
        <Button type="button" onClick={exportFarm}>Export farm CSV</Button>
      </div>
      <p role="status" className="mt-2 text-ink">{note}</p>
    </Card>
  );
}
