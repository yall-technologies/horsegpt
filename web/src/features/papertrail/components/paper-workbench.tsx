"use client";
import { useState } from "react";
import { Button, Card } from "@core/ui";
import { parsePlainPaper } from "../domain/parse-plain";
import { secondCheck } from "../domain/second-check";
import { matchCsvColumns, farmExportRows } from "../domain/csv-match";

export function PaperWorkbench() {
  const [text, setText] = useState("Registered name: Dusty\nSire: Peppy\nFoal date: 2018-04-01");
  const [note, setNote] = useState("Paste paper text, then read it.");
  function readPaper() {
    const fields = parsePlainPaper(text);
    const conflicts = secondCheck(
      { foal_date: "2018-04-01", sire: "Peppy" },
      { foal_date: fields.find((f) => f.key === "foal_date")?.value ?? "", sire: fields.find((f) => f.key === "sire")?.value ?? "" },
    );
    const csv = matchCsvColumns(["Barn Name", "Sire"]);
    setNote(`${fields.length} fields. ${conflicts.length} checker questions. CSV maps ${csv[0]?.target ?? "none"}.`);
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
