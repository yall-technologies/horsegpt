import { CARE_FIELDS, fieldWords, isCareField } from "../../../../lib/care-fields.ts";
import { kindLabel } from "../../../../lib/care-kinds.ts";
import { longDate } from "../../../../lib/care-dates.ts";

// What a record said before, in plain words. Pure, unit-tested in tests/unit/horse-health-records.test.mjs.
export type RecordCopy = {
  occurred_on: string; title: string | null; kind: string; next_due_on: string | null; expires_on: string | null; only_me?: boolean;
  file_paths?: string[] | null; details: Record<string, unknown> | null;
};
export type HistoryRow = {
  id: string; record_id: string; action: "changed" | "removed"; reason: string | null; before: RecordCopy; who: string | null; changed_at: string; put_back_at: string | null;
};
export type ChangeLine = { label: string; before: string; after: string };
const EMPTY = "empty";

const day = (v: string | null | undefined) => (v ? longDate(v) : EMPTY);
const said = (key: string, v: unknown): string => {
  if (v == null || v === "") return EMPTY;
  if (Array.isArray(v)) return v.length ? v.join(", ").replace(/_/g, " ") : EMPTY;
  return isCareField(key) ? fieldWords(key, String(v)) : String(v);
};
const labelOf = (key: string) => (isCareField(key) ? CARE_FIELDS[key].label : key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()));
const INTERNAL = new Set(["app_kind", "from", "imported"]);

export function changesBetween(before: RecordCopy, after: RecordCopy): ChangeLine[] {
  const out: ChangeLine[] = [];
  const add = (label: string, a: string, b: string) => { if (a !== b) out.push({ label, before: a, after: b }); };
  add("Date", day(before.occurred_on), day(after.occurred_on));
  add("Title", before.title ?? EMPTY, after.title ?? EMPTY);
  add("Next due", day(before.next_due_on), day(after.next_due_on));
  add("Good until", day(before.expires_on), day(after.expires_on));
  add("Who sees it", before.only_me ? "Only me" : "Same as the horse", after.only_me ? "Only me" : "Same as the horse");
  add("Photos and files", String(before.file_paths?.length ?? 0), String(after.file_paths?.length ?? 0));
  const a = before.details ?? {}, b = after.details ?? {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (!INTERNAL.has(key)) add(labelOf(key), said(key, a[key]), said(key, b[key]));
  return out;
}

/** Each change with what it changed: a copy is compared with the copy after it, and the newest with the record as it is now. */
export function changeSteps(rows: HistoryRow[], now: RecordCopy): { row: HistoryRow; lines: ChangeLine[] }[] {
  return rows.filter((r) => r.action === "changed").map((row, i, all) => ({ row, lines: changesBetween(row.before, all[i - 1]?.before ?? now) }));
}
export const copyTitle = (c: RecordCopy) => c.title || kindLabel(typeof c.details?.app_kind === "string" ? c.details.app_kind : c.kind);
