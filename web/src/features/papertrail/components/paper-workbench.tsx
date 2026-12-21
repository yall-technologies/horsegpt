"use client";
import { useState } from "react";
import { Button, Card } from "@core/ui";
import { parsePlainPaper, needsAiFallback } from "../domain/parse-plain";
import { secondCheck } from "../domain/second-check";
import { matchCsvColumns, farmExportRows } from "../domain/csv-match";
import { webpThumbPath } from "../domain/exif-strip";
import { cogginsCascadeTargets, registrationCascadeTargets } from "../domain/cascade";
import { LIST } from "../config/limits";

export function PaperWorkbench() {
  const [text, setText] = useState("");
  const [note, setNote] = useState("Paste paper text, then read it.");
  function readPaper() {
    const fields = parsePlainPaper(text);
    const left = Object.fromEntries(fields.map((f) => [f.key, f.value]));
    const conflicts = secondCheck(left, left);
    const csv = matchCsvColumns(["Barn Name", "Sire"]);
    const fallback = needsAiFallback(text, LIST.rows);
    setNote(`${fields.length} fields. ${conflicts.length} checker questions. CSV maps ${csv[0]?.target ?? "none"}. AI fallback: ${fallback ? "yes" : "no"}. Thumb ${webpThumbPath("paper.jpg")}. Cascades ${cogginsCascadeTargets().length + registrationCascadeTargets().length}.`);
  }
  function exportFarm() {
    setNote(farmExportRows([{ registered_name: "Dusty", barn_name: "D" }]).trim());
  }
  return (
    <Card>
      <label className="grid gap-1 text-ink">
        Paper text
        <textarea className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="primary" onClick={readPaper}>Read paper</Button>
        <Button type="button" onClick={exportFarm}>Export farm CSV</Button>
      </div>
      <p role="status" className="mt-2 text-ink">{note}</p>
    </Card>
  );
}
