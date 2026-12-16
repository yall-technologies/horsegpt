"use client";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { RESULT_FIELDS, duplicateLines, guessMapping, mapRows, parseCsv, sheetTotals, type CsvTable, type Mapping, type ResultField } from "@/lib/csv-results";
import { PENDING_DAYS } from "@/lib/community-core";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { Field, Select, TextInput } from "@/components/care/fields";

const PREVIEW = 8;
const money = (n: number | null) => (n == null ? "" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }));
const SHOWN: ResultField[] = ["horse", "place", "time", "money", "rider", "class", "division"];

type Done = { added: number; pending: number; duplicates: number; on: string };

// Add results from a spreadsheet (CSV): pick the file, check which column is which, look at the preview
// with any problems by line, then confirm. The sheet is kept as proof, so the rows come in as T4.
export function CsvImport({ eventId, eventName }: { eventId?: string | null; eventName?: string | null }) {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [table, setTable] = useState<CsvTable | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [event, setEvent] = useState(eventName ?? "");
  const [date, setDate] = useState("");
  const [mine, setMine] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const mapped = useMemo(() => (table ? mapRows(table, mapping, { event, date }) : null), [table, mapping, event, date]);
  const badLines = useMemo(() => new Set(mapped?.problems.map((p) => p.line) ?? []), [mapped]);
  const dups = useMemo(() => (mapped ? duplicateLines(mapped.rows) : []), [mapped]);
  const good = useMemo(() => mapped?.rows.filter((r) => !badLines.has(r.line) && !dups.includes(r.line)) ?? [], [mapped, badLines, dups]);
  const totals = sheetTotals(good);

  async function pick(f: File | undefined) {
    setReadError(null); setDone(null); setError(null);
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) { setReadError("That's an Excel file. In Excel, choose File, Save As, and pick CSV. Then add the CSV here."); return; }
    if (f.size > 2_000_000) { setReadError("That sheet is over 2 MB. Split it into smaller sheets."); return; }
    const text = await f.text().catch(() => "");
    const t = parseCsv(text);
    if (!t.headers.length || !t.rows.length) { setReadError("No rows found. Check it's a results sheet with a header row."); return; }
    setFile(f); setTable(t); setMapping(guessMapping(t.headers));
  }

  async function confirm() {
    setError(null);
    if (!mine) { setError("Tick the box to say the sheet is yours to share."); return; }
    if (!good.length) { setError("No rows are ready to add. Fix the column choices above."); return; }
    if (!navigator.onLine) { setError("No signal. Your sheet is still here: try again when you have signal."); return; }
    const form = new FormData();
    form.set("method", "csv");
    form.set("event", JSON.stringify({ id: eventId ?? null, name: event, date }));
    form.set("rows", JSON.stringify(good));
    if (file) form.set("file", file, file.name);
    setBusy(true);
    try {
      const res = await fetch("/api/community/results", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "That didn't save. Try again.");
      else setDone({ ...(data as Omit<Done, "on">), on: new Date(Date.now() + PENDING_DAYS * 86_400_000).toLocaleDateString("en-US", { month: "short", day: "numeric" }) });
    } catch {
      setError("That didn't save. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status" aria-live="polite" className="grid gap-3 rounded-[16px] border border-[#B9D8BF] bg-ok-soft p-4 md:p-5">
        <p className="flex items-center gap-2 text-[18px] font-semibold"><Icon name="check" className="text-ok" />Added {done.added} {done.added === 1 ? "result" : "results"}</p>
        <p>Pending: official {done.on} unless disputed.{done.duplicates ? ` ${done.duplicates} were already in HorseGPT, so they were matched instead of added again.` : ""}</p>
        <p><Link href="/claims?tab=added">See them in My claims</Link></p>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <label htmlFor={`${id}-f`} className="grid min-h-32 cursor-pointer place-items-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-[#9AA3A1] bg-side px-4 py-5 text-center hover:bg-soft">
          <Icon name="doc" size={30} className="text-teal-dark" />
          <span className="text-[17px] font-semibold">{file ? `Picked ${file.name}` : table ? "Pick a different sheet" : "Pick the results sheet (CSV)"}</span>
          <span className="text-[15px] text-muted">The same sheet you send Equi-Stat or your association. From Excel: File, Save As, CSV.</span>
          <input id={`${id}-f`} type="file" accept=".csv,text/csv,.xls,.xlsx" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {readError && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{readError}</p>}
      </div>

      {table && mapped && (
        <>
          <section aria-labelledby={`${id}-map`} className="grid gap-3">
            <h2 id={`${id}-map`}>1. Which column is which?</h2>
            <p className="text-[15.5px]">We guessed from the header row: {table.rows.length} rows, {table.headers.length} columns. Change any that are wrong.</p>
            <div className="grid gap-x-4 gap-y-3 md:grid-cols-3">
              {RESULT_FIELDS.map((f) => (
                <Field key={f.key} label={`${f.label}${f.required ? " (needed)" : ""}`} htmlFor={`${id}-${f.key}`}>
                  <Select id={`${id}-${f.key}`} value={mapping[f.key] ?? ""} onChange={(e) => {
                    const v = e.target.value === "" ? undefined : Number(e.target.value);
                    setMapping((m) => {
                      const next: Mapping = { ...m };
                      for (const k of Object.keys(next) as ResultField[]) if (v != null && next[k] === v) delete next[k];
                      if (v == null) delete next[f.key]; else next[f.key] = v;
                      return next;
                    });
                  }}>
                    <option value="">Not in this sheet</option>
                    {table.headers.map((h, i) => <option key={i} value={i}>{h}{table.rows[0]?.[i] ? ` (e.g. ${table.rows[0][i].slice(0, 18)})` : ""}</option>)}
                  </Select>
                </Field>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Event name" htmlFor={`${id}-ev`} hint={mapping.event != null ? "Used only where the Event column is blank." : "The sheet has no Event column, so this goes on every row."}>
                <TextInput id={`${id}-ev`} value={event} onChange={(e) => setEvent(e.target.value)} placeholder="For example: Winter Series Round 3" aria-describedby={`${id}-ev-hint`} />
              </Field>
              <Field label="Event date" htmlFor={`${id}-dt`} hint={mapping.date != null ? "Used only where the Date column is blank." : "The sheet has no Date column."}>
                <TextInput id={`${id}-dt`} type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-describedby={`${id}-dt-hint`} />
              </Field>
            </div>
          </section>

          <section aria-labelledby={`${id}-pre`} className="grid gap-3">
            <h2 id={`${id}-pre`}>2. Check the preview</h2>
            <div className="overflow-x-auto rounded-[14px] border border-line" tabIndex={0} role="region" aria-label="Preview of the first rows">
              <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
                <thead className="bg-side">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">Line</th>
                    {SHOWN.map((k) => <th key={k} scope="col" className="px-3 py-2 font-semibold">{RESULT_FIELDS.find((f) => f.key === k)!.label}</th>)}
                    <th scope="col" className="px-3 py-2 font-semibold">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {mapped.rows.slice(0, PREVIEW).map((r) => {
                    const bad = badLines.has(r.line) || dups.includes(r.line);
                    return (
                      <tr key={r.line} className={cx("border-t border-line", bad && "bg-error-soft")}>
                        <td className="px-3 py-2 num">{r.line}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold">{r.horse}</td>
                        <td className="px-3 py-2 num">{r.place != null ? `${r.tie ? "T-" : ""}${r.place}` : ""}</td>
                        <td className="px-3 py-2 num">{r.time ?? ""}</td>
                        <td className="px-3 py-2 num">{money(r.money)}</td>
                        <td className="px-3 py-2">{r.rider ?? ""}</td>
                        <td className="px-3 py-2">{r.className ?? ""}</td>
                        <td className="px-3 py-2">{r.division ?? ""}</td>
                        <td className="px-3 py-2 font-semibold">{bad ? <span className="inline-flex items-center gap-1"><Icon name="alert" size={16} className="text-error" />Fix</span> : "Ready"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {mapped.rows.length > PREVIEW && <p className="text-[15px] text-muted">Showing {PREVIEW} of {mapped.rows.length} rows.</p>}
            {(mapped.problems.length > 0 || dups.length > 0 || mapped.skipped.length > 0) && (
              <div className="grid gap-1 rounded-[12px] border border-gold-line bg-gold-soft px-3.5 py-3 text-[15px]">
                <p className="font-semibold">These rows won&apos;t be added until fixed:</p>
                <ul className="list-disc pl-5">
                  {mapped.problems.slice(0, 8).map((p, i) => <li key={i}>Line {p.line}: {p.message}</li>)}
                  {dups.slice(0, 4).map((l) => <li key={`d${l}`}>Line {l}: same as an earlier row</li>)}
                  {mapped.skipped.length > 0 && <li>Lines {mapped.skipped.slice(0, 6).join(", ")}: no horse name</li>}
                  {mapped.problems.length > 8 && <li>And {mapped.problems.length - 8} more</li>}
                </ul>
              </div>
            )}
          </section>

          <section aria-labelledby={`${id}-ok`} className="grid gap-3">
            <h2 id={`${id}-ok`}>3. Add them</h2>
            <p className="text-[16px] num"><strong>{totals.rows}</strong> results for <strong>{totals.horses}</strong> horses, <strong>{money(totals.money) || "$0"}</strong> paid on {totals.paid} checks.</p>
            <p className="text-[15px]">Each one shows as Pending for {PENDING_DAYS} days, then becomes official unless someone disputes it with proof. Rows already in HorseGPT are matched, not added twice.</p>
            <label className="flex min-h-12 items-start gap-3 text-[15.5px]">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--color-teal)]" />
              <span>This sheet is mine to share (I&apos;m the producer or secretary, or these are posted results), and HorseGPT can publish the results in it.</span>
            </label>
            {error && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{error}</p>}
            <Button variant="primary" onClick={confirm} disabled={busy || !good.length} aria-busy={busy} className="w-full md:w-auto md:justify-self-start">
              {busy ? "Adding…" : `Add ${good.length} ${good.length === 1 ? "result" : "results"}`}
            </Button>
          </section>
        </>
      )}
    </div>
  );
}
