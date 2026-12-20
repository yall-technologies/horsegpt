import "server-only";
import { z } from "zod";
import { callName } from "@/lib/data/care";
import { addExpense, deleteExpense } from "@/lib/data/money";
import { EXPENSE_KINDS, type ExpenseKind } from "@/lib/expense-csv";
import { dayOf } from "../../domain/agent-policy";
import { opt, horseFor, isErr, money } from "./kit";
import { define } from "./types";

const BARE_10 = 10;
const BARE_120 = 120;
const BARE_1_000_000 = 1_000_000;
export const addExpenseAction = define({
  key: "add_expense", label: "Add an expense", area: "money", risk: "auto", reach: "private",
  describe: `Record money the member spent. kind is one of: ${EXPENSE_KINDS.join(", ")}.`,
  input: z.object({
    amount: z.number().positive().max(BARE_1_000_000).describe("Dollars"), kind: z.enum(EXPENSE_KINDS), date: opt(BARE_10), vendor: opt(BARE_120), notes: opt(500), horse: opt(BARE_120),
  }),
  preview: async (a) => `Record ${money(Math.round(a.amount * 100))} for ${a.kind}`,
  run: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const date = dayOf(a.date, ctx.today) ?? ctx.today;
    const cents = Math.round(a.amount * 100);
    const r = await addExpense({ date, kind: a.kind as ExpenseKind, cents, vendor: a.vendor || null, notes: a.notes || null, horses: h ? [{ id: h.id, cents }] : [] });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Recorded ${money(cents)} ${a.kind}${a.vendor ? ` at ${a.vendor}` : ""}${h ? ` for ${callName(h)}` : ""}`, result: { table: "expenses", id: r.id }, link: "/money" };
  },
  undo: async (r) => { const x = await deleteExpense(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
});
