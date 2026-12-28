import type { Block, Entry } from "./blocks";
import { answerText } from "./made-entry.ts";

const RISKY = /^[=+\-@\t\r]/;
const PLAIN_NEGATIVE = /^-\d+(\.\d+)?$/;
const NAME_MAX = 40;

/** One cell. A value a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvCell(value: string): string {
  const safe = RISKY.test(value) && !PLAIN_NEGATIVE.test(value) ? `'${value}` : value;
  return /[",\t\r\n]|^ | $/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** The boxes of the app now, then anything saved under a box that has since gone, headed by its key. */
export function csvColumns(blocks: readonly Block[], entries: readonly Entry[]): { key: string; label: string }[] {
  const columns = blocks.flatMap((b) => (b.type === "field" || b.type === "checklist" ? [{ key: b.key, label: b.label }] : []));
  const seen = new Set(columns.map((c) => c.key));
  for (const e of entries) {
    for (const key of Object.keys(e.data)) {
      if (!seen.has(key)) { seen.add(key); columns.push({ key, label: key }); }
    }
  }
  return columns;
}

export function entriesCsv(blocks: readonly Block[], entries: readonly Entry[]): string {
  const columns = csvColumns(blocks, entries);
  const rows = [
    ["Saved", "Last changed", ...columns.map((c) => c.label)],
    ...entries.map((e) => [e.created_at, e.updated_at, ...columns.map((c) => (e.data[c.key] === undefined ? "" : answerText(e.data[c.key]!)))]),
  ];
  return `${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** A file name from the app's name, safe letters only. */
export function fileName(name: string, ending: "csv" | "json"): string {
  const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, NAME_MAX).replace(/^-+|-+$/g, "");
  return `${base || "my-entries"}.${ending}`;
}
