"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Card } from "@core/ui";
import { needsAiFallback, parsePlainPaper, type PaperField } from "../domain/parse-plain";
import { secondCheck } from "../domain/second-check";
import { matchCsvColumns, farmExportRows } from "../domain/csv-match";
import { LIST } from "../config/limits";

type Props = { farmRows?: Record<string, string>[]; existingFields?: Record<string, string> };
type Reading = { fields: PaperField[]; questions: string[]; columns: string[] };

const pretty = (key: string) => key.replaceAll("_", " ");

function read(text: string, onFile: Record<string, string>): Reading {
  const fields = parsePlainPaper(text);
  const found = Object.fromEntries(fields.map((f) => [f.key, f.value]));
  const headers = fields.length ? [] : text.split(/\r?\n/)[0]?.split(",").filter((h) => h.trim()) ?? [];
  return {
    fields,
    questions: secondCheck(found, onFile).map((c) => c.question),
    columns: headers.length > 1 ? matchCsvColumns(headers).map((c) => pretty(c.target)) : [],
  };
}

function download(rows: Record<string, string>[]) {
  const url = URL.createObjectURL(new Blob([farmExportRows(rows)], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "my-horses.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function PaperWorkbench({ farmRows = [], existingFields = {} }: Props) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Reading | null>(null);
  const empty = result && result.fields.length === 0 && result.columns.length === 0;
  return (
    <Card>
      <h2 className="text-[18px]">Read a paper</h2>
      <textarea className="input mt-3 min-h-28" aria-label="Paper text" placeholder={"Registered name: \nSire: \nDam: "}
        value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" disabled={!text.trim()} onClick={() => setResult(read(text, existingFields))}>Read it</Button>
        <Button disabled={farmRows.length === 0} onClick={() => download(farmRows)}>Download my horses</Button>
      </div>
      <div role="status">
        {empty ? <p className="mt-3 text-[15px] text-muted">Nothing readable yet. {needsAiFallback(text, LIST.rows) ? <>For a photo or scan, <Link href="/uploads" className="font-semibold text-teal underline">upload it</Link> and AI will read it.</> : "Put each fact on its own line, like Sire: and the name."}</p> : null}
        {result?.fields.length ? (
          <dl className="mt-3 divide-y divide-line">
            {result.fields.map((f) => (
              <div key={f.key} className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted first-letter:uppercase">{pretty(f.key)}</dt><dd className="text-right font-semibold long-text">{f.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {result?.columns.length ? <p className="mt-3 text-[15px]">Columns found: {result.columns.join(", ")}.</p> : null}
        {result?.questions.map((q) => <p key={q} className="mt-3 text-[15px] font-semibold">{q}</p>)}
      </div>
    </Card>
  );
}
