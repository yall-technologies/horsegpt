"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { listHorses } from "@/lib/data/care";
import { addExpense, deleteExpense, importExpenses, listExpenses, setReceipt } from "@/lib/data/money";
import { addRecordFiles } from "@features/uploads-documents/server";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { removeReceipt } from "@/lib/data/money-extra";
import { monthRows, parseRecurring } from "@/lib/money-plus";
import { MILEAGE_RATE_CENTS_2026, mileageCents, mileageNotes } from "@/lib/schedule-f";
import { EXPENSE_KINDS, equalSplit, importExpensesCsv, isKind, KIND_LABEL } from "@/lib/expense-csv";
import { parseMoney } from "@/lib/csv-results";
import { getTz } from "@core/config/tz";
import { WHY_WORDS, readNumber } from "@/lib/read-number";

import { need } from "@core/data/need";
// Writes for the money screens. Each returns plain words the screen shows (and reads out).
export type MoneyResult = { ok: boolean; message: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const refresh = () => { revalidatePath("/money"); revalidatePath("/care/[horseId]", "page"); };
const dollars = (c: number) => `$${(c / 100).toFixed(2)}`;

export async function addExpenseAction(_: MoneyResult, f: FormData): Promise<MoneyResult> {
  try {
    const today = todayIn(await getTz());
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day you paid. It can't be in the future." };
    const kind = str(f, "kind", 20);
    if (!isKind(kind)) return { ok: false, message: `Pick a category: ${EXPENSE_KINDS.map((k) => KIND_LABEL[k]).slice(0, 5).join(", ")}...` };
    const amt = parseMoney(str(f, "amount", 14));
    if (amt == null || Number.isNaN(amt) || !(amt > 0) || amt > 1_000_000) return { ok: false, message: "Enter the amount as a number more than 0, like 120.50." };
    const cents = Math.round(amt * 100);
    const have = new Map((await listHorses()).rows.map((h) => [h.id, h]));
    const ids = [...new Set(f.getAll("horse").map(String))].filter((id) => have.has(id));
    let horses: { id: string; cents: number }[] = [];
    if (ids.length === 1) horses = [{ id: (ids[0] ?? ""), cents }];
    else if (ids.length > 1) {
      if (str(f, "split", 8) === "custom") {
        horses = ids.map((id) => ({ id, cents: Math.round((parseMoney(str(f, `amt_${id}`, 14)) ?? 0) * 100) }));
        if (horses.some((h) => !(h.cents >= 0))) return { ok: false, message: "Each horse's part must be a number, like 60.25." };
        const sum = horses.reduce((n, h) => n + h.cents, 0);
        if (sum !== cents) return { ok: false, message: `The parts add up to ${dollars(sum)}, but the bill is ${dollars(cents)}. Change the parts so they match.` };
      } else horses = equalSplit(cents, ids).map((s) => ({ id: s.id, cents: s.cents }));
    }
    const r = await addExpense({ date, kind, cents, vendor: str(f, "vendor", 120) || null, notes: str(f, "notes", 1000) || null, horses });
    if (!r.ok) return { ok: false, message: r.error };
    // Files the phone already sent to storage, and what the member linked the expense to (farm, business, other animals; horses too).
    const paths = f.getAll("file_path").map(String);
    const names2 = f.getAll("file_name").map(String);
    const mimes = f.getAll("file_mime").map(String);
    const sizes = f.getAll("file_size").map(Number);
    const files = paths.map((path, i) => ({ path, name: names2[i] || "File", mime: mimes[i] || "application/octet-stream", size: sizes[i] || 0 }));
    const filed = await addRecordFiles("expense", r.id, files);
    const extra = parseLinks(str(f, "links", 6000));
    const linked = extra.length ? await saveLinks("expense", r.id, extra) : { ok: true as const };
    refresh();
    const warn = !filed || !linked.ok ? " The expense is saved, but the files or links didn't attach. Open it and try again." : "";
    const names = horses.map((h) => have.get(h.id)!.barnName?.trim() || have.get(h.id)!.name);
    return { ok: true, message: `Saved ${dollars(cents)} for ${KIND_LABEL[kind].toLowerCase()}${names.length > 1 ? `, split between ${names.join(" and ")} (${horses.map((h) => dollars(h.cents)).join(" and ")})` : names.length ? ` for ${names[0]}` : ""}.${warn}` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteExpenseAction(id: string): Promise<MoneyResult> {
  try {
    const r = await deleteExpense(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Expense removed." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function importExpensesAction(_: MoneyResult, f: FormData): Promise<MoneyResult> {
  try {
    const file = f.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first. In Excel or Sheets, save the sheet as CSV." };
    if (file.size > 1_000_000) return { ok: false, message: "That file is too big. Split it into files under 1 MB." };
    const parsed = importExpensesCsv(await file.text());
    if (!parsed.rows.length) return { ok: false, message: parsed.problems[0]?.message ?? "I didn't find any expenses in that file." };
    const r = await importExpenses(parsed.rows);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    const bad = parsed.problems.length;
    return { ok: true, message: `Added ${r.added} expense${r.added === 1 ? "" : "s"} from the ${parsed.layout} file.${r.skipped ? ` ${r.skipped} already on file, skipped.` : ""}${r.unmatched ? ` ${r.unmatched} had a horse name I didn't recognize: saved without a horse.` : ""}${bad ? ` ${bad} line${bad === 1 ? "" : "s"} skipped: ${parsed.problems.slice(0, 3).map((p) => p.message).join(" ")}` : ""}` };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** The phone sends the file straight to storage (photos are too big for a form post); this saves where it went. */
export async function saveReceiptPathAction(id: string, path: string): Promise<MoneyResult> {
  try {
    const set = await setReceipt(id, path);
    if (!set.ok) { await removeReceipt(path); return { ok: false, message: set.error }; }
    refresh();
    return { ok: true, message: "Receipt saved." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function addMileageAction(_: MoneyResult, f: FormData): Promise<MoneyResult> {
  try {
    const today = todayIn(await getTz());
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day you drove. It can't be in the future." };
    const read = readNumber(str(f, "miles", 20), { min: 0.1, max: 5000 });
    if (!read.ok) return { ok: false, message: read.why === "empty" ? "Enter the miles as a number more than 0, like 120. For a round trip, enter the whole trip." : WHY_WORDS[read.why] };
    const miles = read.value;
    const rate = parseMoney(str(f, "rate", 8));
    if (rate == null || Number.isNaN(rate) || !(rate > 0) || rate > 300) return { ok: false, message: `Enter the rate in cents a mile. The IRS 2026 business rate is ${MILEAGE_RATE_CENTS_2026}.` };
    const cents = mileageCents(miles, rate);
    const have = new Map((await listHorses()).rows.map((h) => [h.id, h]));
    const ids = [...new Set(f.getAll("horse").map(String))].filter((id) => have.has(id));
    const horses = ids.length === 1 ? [{ id: need(ids[0], "horse id"), cents }] : ids.length > 1 ? equalSplit(cents, ids).map((s) => ({ id: s.id, cents: s.cents })) : [];
    const r = await addExpense({ date, kind: "hauling", cents, vendor: "Mileage", notes: mileageNotes({ miles, rateCents: rate, route: str(f, "route", 200) }), horses });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/money/mileage"); refresh();
    return { ok: true, message: `Saved ${miles} miles: ${dollars(cents)} at ${rate} cents a mile.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** Make this month's rows from the member's recurring bills (kept in this browser). A bill already made for the month is skipped. */
export async function makeMonthAction(templatesJson: string, ym: string): Promise<MoneyResult> {
  try {
    if (!/^\d{4}-\d{2}$/.test(ym)) return { ok: false, message: "Pick a month." };
    const have = new Set((await listHorses()).rows.map((h) => h.id));
    const templates = parseRecurring(templatesJson).filter((t) => isKind(t.kind)).map((t) => ({ ...t, horses: t.horses.filter((h) => have.has(h)) }));
    if (!templates.length) return { ok: false, message: "Add a recurring bill first." };
    const from = `${ym}-01`, to = `${ym}-${String(new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()).padStart(2, "0")}`;
    const existing = await listExpenses(from, to);
    if (existing.state === "error") return { ok: false, message: "I couldn't check what is already saved, so nothing was added. Try again." };
    const rows = monthRows(templates, ym, existing.rows.map((e) => e.notes ?? ""), equalSplit);
    let made = 0;
    for (const m of rows) {
      const r = await addExpense({ date: m.date, kind: m.kind as never, cents: m.cents, vendor: m.vendor, notes: m.notes, horses: m.horses.map((h) => ({ id: h.id, cents: h.cents })) });
      if (!r.ok) return { ok: false, message: `${made ? `Added ${made}, then stopped: ` : ""}${r.error}` };
      made++;
    }
    refresh();
    return { ok: true, message: made ? `Added ${made} bill${made === 1 ? "" : "s"} for ${ym}.${rows.length < templates.length ? ` ${templates.length - rows.length} already made this month, skipped.` : ""}` : `Everything for ${ym} was already added.` };
  } catch { return { ok: false, message: OFFLINE }; }
}
