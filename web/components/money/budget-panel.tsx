"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { budgetRows, parseBudgets, type Budgets } from "@/lib/money-plus";
import { EXPENSE_KINDS, KIND_LABEL, dollars, type ExpenseKind } from "@/lib/expense-csv";

// Monthly budget for each category, kept in this browser only (localStorage "hg-budgets:<user id>"): there is no table for it.
// Over or under is worked out from this month's spending, which the page passes in. Changing browsers means setting them again.
export function BudgetPanel({ userId, spent }: { userId: string; spent: Record<string, number> }) {
  const key = `hg-budgets:${userId}`;
  const [b, setB] = useState<Budgets>({});
  const [edit, setEdit] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { try { setB(parseBudgets(localStorage.getItem(key))); } catch { /* private mode: budgets just don't stick */ } setReady(true); }, [key]);
  const save = (fd: FormData) => {
    const next: Budgets = {};
    for (const k of EXPENSE_KINDS) { const v = Number(String(fd.get(k) ?? "").replace(/[$,\s]/g, "")); if (v > 0) next[k] = Math.round(v * 100); }
    setB(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
    setEdit(false);
  };
  const rows = budgetRows(new Map(Object.entries(spent)), b);
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-3"><h3 className="flex-1 text-[18px]">Monthly budget</h3>
        <Button size="sm" variant="secondary" onClick={() => setEdit((e) => !e)}>{edit ? "Close" : rows.length ? "Change budget" : "Set a budget"}</Button></div>
      <p className="mb-3 text-[14.5px] text-muted">Saved on this phone or computer only. Compared with what you spent this month.</p>
      {edit && (
        <form action={save} className="mb-4 grid gap-2 sm:grid-cols-2" aria-label="Monthly budget by category">
          {EXPENSE_KINDS.map((k) => (
            <label key={k} className="flex min-h-12 items-center gap-2"><span className="w-28 shrink-0">{KIND_LABEL[k]}</span>
              <span aria-hidden="true">$</span><input name={k} inputMode="decimal" defaultValue={b[k] ? (b[k] / 100).toString() : ""} aria-label={`${KIND_LABEL[k]} budget a month in dollars`} className="input num min-h-12 w-28" /></label>
          ))}
          <div className="sm:col-span-2"><Button type="submit" variant="primary">Save budget</Button></div>
        </form>
      )}
      {!ready ? null : rows.length === 0 ? <p className="text-muted">No budget set yet.</p> : (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.kind}>
              <div className="flex flex-wrap items-baseline gap-2"><span className="flex-1 font-semibold">{KIND_LABEL[r.kind as ExpenseKind] ?? r.kind}</span>
                <span className="num">{dollars(r.spent)} of {dollars(r.budget)}</span>
                <Badge tone={r.state === "over" ? "danger" : r.state === "near" ? "gold" : "teal"}>{r.state === "over" ? `Over by ${dollars(-r.diff)}` : `${dollars(r.diff)} left`}</Badge></div>
              <div aria-hidden="true" className="mt-1 h-2.5 overflow-hidden rounded-full bg-soft"><div className={`h-full rounded-full ${r.state === "over" ? "bg-error" : "bg-teal"}`} style={{ width: `${Math.min(100, (r.spent / r.budget) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
