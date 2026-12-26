import "server-only";
import { classResults, drawList, eventClasses } from "@/lib/data/producer";
import { safeTz } from "@/lib/care-dates";
import { ENTRY_STATUS, LEDGER_KINDS, fmtTime, label, whenIn } from "@/lib/producer-core";
import { readRows } from "../data/call";
import { payoutChecks, payoutsDue, readAll } from "../data/pay-read";
import { csvFile, dollarsCell, type CsvCell } from "../domain/csv-lists";
import { settlement, type SettleRow } from "../domain/settle-groups";

type Entry = { class_id: string; back_number: string | null; rider_name: string | null; horse_name: string | null; status: string; fee_cents: number; draw_position: number | null };
type Money = { kind: string; amount_cents: number; payer_name: string | null; note: string | null; recorded_at: string };
type Build = (eventId: string, tz: string) => Promise<string | null>;
const file = (rows: CsvCell[][], head: string[]) => csvFile(head, rows);

/** One row set for each class of the event; null when any read fails. */
async function byClass(eventId: string, read: (classId: string) => Promise<{ state: string; rows: CsvCell[][] }>): Promise<CsvCell[][] | null> {
  const classes = await eventClasses(eventId);
  if (classes.state === "error") return null;
  const parts = await Promise.all(classes.rows.map(async (c) => { const r = await read(c.id); return { state: r.state, rows: r.rows.map((row) => [c.name, ...row]) }; }));
  return parts.some((p) => p.state === "error") ? null : parts.flatMap((p) => p.rows);
}

const entries: Build = async (eventId) => {
  const [list, classes] = await Promise.all([readAll<Entry>("entries", "class_id,back_number,rider_name,horse_name,status,fee_cents,draw_position", eventId, "created_at"), eventClasses(eventId)]);
  if (list.failed || classes.state === "error") return null;
  const names = new Map(classes.rows.map((c) => [c.id, c.name]));
  return file(list.rows.map((e) => [names.get(e.class_id), e.back_number, e.rider_name, e.horse_name, ENTRY_STATUS[e.status] ?? e.status, dollarsCell(e.fee_cents), e.draw_position]),
    ["Class", "Back number", "Rider", "Horse", "Status", "Entry fee", "Draw"]);
};
const draw: Build = async (eventId, tz) => {
  const rows = await byClass(eventId, async (id) => {
    const r = await drawList(id);
    return { state: r.state, rows: r.rows.map((d) => [d.draw_position, whenIn(d.ride_at, safeTz(tz)), d.back_number, d.rider_name, d.horse_name, ENTRY_STATUS[d.entry_status] ?? d.entry_status, d.drag_before ? "Yes" : ""]) };
  });
  return rows && file(rows, ["Class", "Draw", "Run time", "Back number", "Rider", "Horse", "Status", "Drag before"]);
};
const results: Build = async (eventId) => {
  const rows = await byClass(eventId, async (id) => {
    const r = await classResults(id);
    return { state: r.state, rows: r.rows.map((x) => [x.division, x.place, x.time_seconds == null ? "" : fmtTime(x.time_seconds), x.score, x.no_time_code, dollarsCell(x.money_cents), x.back_number, x.rider_name, x.horse_name, x.status === "unofficial" ? "Not official" : "Official"]) };
  });
  return rows && file(rows, ["Class", "Division", "Place", "Time", "Score", "No time", "Money", "Back number", "Rider", "Horse", "Result is"]);
};
const money: Build = async (eventId, tz) => {
  const list = await readAll<Money>("office_ledger", "kind,amount_cents,payer_name,note,recorded_at", eventId, "recorded_at");
  return list.failed ? null : file(list.rows.map((l) => [whenIn(l.recorded_at, safeTz(tz)), label(LEDGER_KINDS, l.kind), l.payer_name, l.note, dollarsCell(l.amount_cents)]), ["When", "Kind", "Who", "Note", "Amount"]);
};
const payouts: Build = async (eventId) => {
  const [due, checks] = await Promise.all([payoutsDue(eventId), payoutChecks(eventId)]);
  if (due.failed || checks.failed) return null;
  const numbers = (key: string) => checks.rows.filter((c) => c.payee_key === key && c.status !== "void" && c.check_no).map((c) => c.check_no).join("; ");
  return file(due.rows.map((d) => [d.payee_name ?? "Name to be added", dollarsCell(d.won_cents), dollarsCell(d.paid_cents), dollarsCell(d.due_cents), numbers(d.payee_key)]), ["Name", "Won", "Handed over", "Left", "Check numbers"]);
};
const settle: Build = async (eventId) => {
  const got = await readRows<SettleRow>("event_settlement", { p_event: eventId });
  if (got.failed) return null;
  const s = settlement(got.rows);
  const rows: CsvCell[][] = s.groups.flatMap((g) => g.rows.map((r) => [g.title, r.label, dollarsCell(r.cents)]));
  return file([...rows, ["Still open", "Classes not final", s.openClasses]], ["Part", "Line", "Amount"]);
};

export const CSV_LISTS: ReadonlyMap<string, Build> = new Map([["entries", entries], ["draw", draw], ["results", results], ["money", money], ["payouts", payouts], ["settlement", settle]]);
