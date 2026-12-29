import "server-only";
import type { ExportExpense, ExpenseKind, ImportRow } from "@/lib/expense-csv";
import { keptCost } from "@/lib/kept-cost";
import { callName, listHorses, type Horse } from "./care";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

import { need } from "../../src/core/data/need.ts";
// Expenses with splits by horse, and the money report. Backend (20261216130000_horsegpt_barn_care.sql, schema horsegpt):
//   expenses (id, created_by, barn_id null = mine, animal_id, kind (vet, farrier, ... other), amount_cents, spent_on, vendor, notes, care_record_id),
//   expense_splits (expense_id, animal_id, amount_cents): when a bill is shared between horses, expenses.animal_id stays empty and
//     each horse's part is a split row (the parts add up to the bill).
//   money_report(p_barn, p_from, p_to) -> (animal_id, animal_name, kind, expense_cents, income_cents): totals by horse and category.
//   Costs saved on care records (a vet visit with a price) also land in expenses, so they show here too.
// Everything here is the member's own expenses (barn_id empty). Nobody is asked to pay: there are no plan checks.

const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);

export type Expense = {
  id: string; date: string; kind: string; cents: number; vendor: string | null; notes: string | null; animalId: string | null;
  splits: { animalId: string; cents: number }[]; fromRecord: boolean; onlyMe: boolean; receiptPath: string | null;
};
type ExpenseRow = {
  id: string; spent_on: string; kind: string; amount_cents: number | string; vendor: string | null; notes: string | null; animal_id: string | null;
  care_record_id: string | null; care_records: { only_me: boolean } | null; receipt_path: string | null; expense_splits: { animal_id: string; amount_cents: number | string }[] | null;
};

export async function listExpenses(from: string, to: string): Promise<Loaded<Expense>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<ExpenseRow>(sb.from("expenses")
    .select("id,spent_on,kind,amount_cents,vendor,notes,animal_id,care_record_id,care_records(only_me),receipt_path,expense_splits(animal_id,amount_cents)")
    .gte("spent_on", from).lte("spent_on", to).order("spent_on", { ascending: false }).order("created_at", { ascending: false }).limit(3000));
  return { state: r.state, rows: r.rows.map((e) => ({
    id: e.id, date: e.spent_on, kind: e.kind, cents: Number(e.amount_cents), vendor: e.vendor, notes: e.notes, animalId: e.animal_id,
    splits: (e.expense_splits ?? []).map((s) => ({ animalId: s.animal_id, cents: Number(s.amount_cents) })), fromRecord: Boolean(e.care_record_id), onlyMe: keptCost(e.care_record_id, e.care_records), receiptPath: e.receipt_path })) };
}

export type NewExpense = { date: string; kind: ExpenseKind; cents: number; vendor: string | null; notes: string | null; horses: { id: string; cents: number }[] };

export async function addExpense(e: NewExpense): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const single = e.horses.length === 1 ? need(e.horses[0], "e.horses[0]").id : null;
  const { data, error } = await sb.from("expenses").insert({
    kind: e.kind, amount_cents: e.cents, spent_on: e.date, vendor: e.vendor, notes: e.notes, animal_id: single,
  }).select("id").single();
  if (error || !data) return savedError(error, "addExpense");
  const id = (data as { id: string }).id;
  if (e.horses.length > 1) {
    const { error: e2 } = await sb.from("expense_splits").insert(e.horses.map((h) => ({ expense_id: id, animal_id: h.id, amount_cents: h.cents })));
    if (e2) {
      await sb.from("expenses").delete().eq("id", id); // never leave a bill without its parts
      return savedError(e2, "addExpense splits");
    }
  }
  return { ok: true, id };
}

/** Keep (or clear) the path of a receipt photo or PDF saved in the member's own folder of the private "records" bucket. */
export async function setReceipt(id: string, path: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!isUuid(id)) return { ok: false, error: "That expense is gone." };
  if (path && !path.startsWith(`${userId}/receipts/`)) return { ok: false, error: "That file isn't yours to attach." };
  const { error } = await sb.from("expenses").update({ receipt_path: path }).eq("id", id);
  if (error) return savedError(error, "setReceipt");
  return { ok: true, id };
}

export async function deleteExpense(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!isUuid(id)) return { ok: false, error: "That expense is gone." };
  const { error } = await sb.from("expenses").delete().eq("id", id);
  if (error) return savedError(error, "deleteExpense");
  return { ok: true, id };
}

/** Add many rows from an imported file. Rows already saved (same day, amount and vendor) are skipped. */
export async function importExpenses(rows: ImportRow[]): Promise<{ ok: true; added: number; skipped: number; unmatched: number } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!rows.length) return { ok: false, error: "There is nothing to add." };
  const horses = (await listHorses()).rows;
  const byName = new Map<string, Horse>();
  for (const h of horses) { byName.set(h.name.toLowerCase(), h); byName.set(callName(h).toLowerCase(), h); }
  const lo = rows.map((r) => r.date).sort()[0] ?? "", hi = rows.map((r) => r.date).sort().at(-1)!;
  const have = await listExpenses(lo, hi);
  if (have.state === "error") return { ok: false, error: "I couldn't check what is already saved, so nothing was added. Try again." };
  const seen = new Set(have.rows.map((e) => `${e.date}|${e.cents}|${(e.vendor ?? "").toLowerCase()}`));
  let skipped = 0, unmatched = 0;
  const fresh: Record<string, unknown>[] = [];
  for (const r of rows) {
    const key = `${r.date}|${r.cents}|${(r.vendor ?? "").toLowerCase()}`;
    if (seen.has(key)) { skipped++; continue; }
    seen.add(key);
    const h = r.horse ? byName.get(r.horse.toLowerCase()) : undefined;
    if (r.horse && !h) unmatched++;
    fresh.push({ kind: r.kind, amount_cents: r.cents, spent_on: r.date, vendor: r.vendor, notes: r.notes, animal_id: h?.id ?? null });
  }
  if (fresh.length) {
    const { error } = await sb.from("expenses").insert(fresh);
    if (error) return savedError(error, "importExpenses");
  }
  return { ok: true, added: fresh.length, skipped, unmatched };
}

export type MoneyRow = { animalId: string | null; name: string | null; kind: string; expense: number; income: number };
type MoneyRaw = { animal_id: string | null; animal_name: string | null; kind: string; expense_cents: number | string | null; income_cents: number | string | null };

export async function moneyReport(from: string, to: string): Promise<Loaded<MoneyRow>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<MoneyRaw>(sb.rpc("money_report", { p_barn: null, p_from: from, p_to: to }));
  return { state: r.state, rows: r.rows.map((x) => ({ animalId: x.animal_id, name: x.animal_name, kind: x.kind, expense: Number(x.expense_cents ?? 0), income: Number(x.income_cents ?? 0) })) };
}

/** Expenses in the shape the CSV export wants (horse names filled in). */
export function forExport(list: Expense[], horses: Horse[]): ExportExpense[] {
  const name = new Map(horses.map((h) => [h.id, callName(h)]));
  return list.map((e) => ({
    id: e.id, date: e.date, kind: e.kind, cents: e.cents, vendor: e.vendor, notes: e.notes,
    horses: e.splits.length ? e.splits.map((s) => ({ name: name.get(s.animalId) ?? "Horse", cents: s.cents }))
      : e.animalId ? [{ name: name.get(e.animalId) ?? "Horse", cents: e.cents }] : [],
  }));
}
