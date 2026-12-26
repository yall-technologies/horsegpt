// A list of results as a spreadsheet file. Every cell goes through csvLine, which keeps a spreadsheet from running text as a formula.
import { csvLine, raw } from "../../../../lib/expense-csv.ts";
import type { RecordLine } from "./lines.ts";

const HEAD = ["Date", "Event", "City", "State", "Class", "Sport", "Go-round", "Place", "Time (seconds)", "Score", "Money", "Horse", "Rider", "Source", "Source link"];
const figure = (n: number | null) => (n == null ? "" : raw(String(n)));

/** With fees, a last column holds the entry fee the member wrote down for that run. */
export const linesCsv = <T extends RecordLine>(lines: T[], feeOf?: (l: T) => number | null) => `${[csvLine(feeOf ? [...HEAD, "My entry fee"] : HEAD), ...lines.map((l) => csvLine([
  l.event_date, l.event_name, l.city, l.state, l.class_name, l.discipline, l.go_round, l.place, figure(l.time_sec), figure(l.score), figure(l.money), l.horse, l.rider,
  l.source_label, l.source_url, ...(feeOf ? [figure(feeOf(l))] : []),
]))].join("\r\n")}\r\n`;

/** "Sample Quick Dash" -> "sample-quick-dash-results.csv" */
export const fileNameOf = (name: string) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "horse"}-results.csv`;
