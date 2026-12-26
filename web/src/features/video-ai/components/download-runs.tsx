"use client";
import { Button } from "@core/ui/button";
import { runsCsv } from "../domain/scorecard";

export type DownloadRow = Parameters<typeof runsCsv>[0][number];

/** Saves the runs the page already holds as a spreadsheet file. */
export function DownloadRuns({ rows }: { rows: DownloadRow[] }) {
  function download() {
    const url = URL.createObjectURL(new Blob([runsCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "runs.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return <Button size="sm" icon="file" onClick={download}>Download my runs (CSV)</Button>;
}
