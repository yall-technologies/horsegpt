"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useId, useMemo, useState, useTransition } from "react";
import { useAccount, whereNote } from "./use-account";
import { makeMonthAction, type MoneyResult } from "@/app/(app)/money/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EXPENSE_KINDS, KIND_LABEL, dollars } from "@/lib/expense-csv";
import { parseRecurring, type Recurring } from "@/lib/money-plus";

// Recurring bills (board, insurance...) are saved on the account (horsegpt.member_settings.recurring_bills), so they follow the member between devices.
// "Make this month's bills" sends them to the server, which adds the month's expenses once (a bill already made for the month is skipped).
export function RecurringPanel({ userId, horses, month }: { userId: string; horses: { id: string; name: string }[]; month: string }) {
  const key = `hg-recurring:${userId}`;
  const [stored, store, where] = useAccount("recurring_bills", key);
  const list = useMemo<Recurring[]>(() => parseRecurring(stored), [stored]);
  const [picked, setPicked] = useState<string[]>([]);
  const [result, setResult] = useState<MoneyResult>(null);
  const [formNote, setFormNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  const persist = (n: Recurring[]) => store(JSON.stringify(n));
  const add = (fd: FormData) => {
    const cents = Math.round(Number(String(fd.get("amount") ?? "").replace(/[$,\s]/g, "")) * 100);
    const day = Number(fd.get("day"));
    const label = String(fd.get("label") ?? "").trim();
    if (!label || !(cents > 0) || !(day >= 1 && day <= 31)) { setFormNote("Give it a name, an amount more than 0, and a day of the month from 1 to 31."); return; }
    setFormNote(null);
    persist([...list, { id: crypto.randomUUID().slice(0, 12), label, kind: String(fd.get("kind")), cents, vendor: String(fd.get("vendor") ?? "").trim() || null, day, horses: picked }]);
    setPicked([]);
  };
  return (
    <div className="grid gap-6">
      <Card>
        <h2 className="mb-1 text-[19px]">Your recurring bills</h2>
        <p className="mb-3 text-[14.5px] text-muted" data-testid="recurring-where">{whereNote(where)}</p>
        {where === "loading" ? <p className="text-muted">Loading your bills...</p> : list.length === 0 ? <p className="text-muted">None yet. Add board, insurance or anything that repeats each month.</p> : (
          <ul className="mb-4 grid gap-2">
            {list.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line px-4 py-3">
                <span className="min-w-0 flex-1"><span className="long-text block font-semibold">{r.label}: {dollars(r.cents)}</span>
                  <span className="long-text block text-[14.5px] text-muted">{KIND_LABEL[r.kind as keyof typeof KIND_LABEL] ?? r.kind}, on day {r.day}{r.vendor ? `, ${r.vendor}` : ""}{r.horses.length ? `, ${r.horses.map((h) => horses.find((x) => x.id === h)?.name ?? "a horse").join(" and ")}` : ""}</span></span>
                <SureButton size="sm" variant="ghost" aria-label={`Remove ${r.label}`} onClick={() => persist(list.filter((x) => x.id !== r.id))}>Remove</SureButton>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={pending || where === "loading" || list.length === 0}
            onClick={() => start(async () => { try { setResult(await makeMonthAction(JSON.stringify(list), month)); } catch { setResult({ ok: false, message: "No signal. Nothing was added." }); } })}>
            {pending ? "Adding..." : `Make ${month} bills`}</Button>
          <span className="text-[14.5px] text-muted">Safe to press twice: a bill is added once a month.</span>
        </div>
        <Note r={result} className="mt-3" />
      </Card>
      <Card>
        <h2 className="mb-3 text-[19px]">Add a recurring bill</h2>
        <form action={add} className="grid gap-4" aria-label="Add a recurring bill">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor={`${id}-l`}><TextInput id={`${id}-l`} name="label" maxLength={80} placeholder="Board, insurance..." required /></Field>
            <Field label="Amount each month ($)" htmlFor={`${id}-a`}><TextInput id={`${id}-a`} name="amount" inputMode="decimal" required autoComplete="off" /></Field>
            <Field label="Category" htmlFor={`${id}-k`}><Select id={`${id}-k`} name="kind" defaultValue="board">{EXPENSE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select></Field>
            <Field label="Day of the month" htmlFor={`${id}-d`} hint="A short month uses its last day."><TextInput id={`${id}-d`} name="day" type="number" min={1} max={31} defaultValue={1} required /></Field>
            <Field label="Paid to" htmlFor={`${id}-v`} hint="Optional"><TextInput id={`${id}-v`} name="vendor" maxLength={120} autoComplete="off" /></Field>
          </div>
          <fieldset className="min-w-0"><legend className="mb-1 font-semibold">Which horses? (split equally)</legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {horses.map((h) => (
                <li key={h.id}><label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                  <input type="checkbox" checked={picked.includes(h.id)} onChange={() => setPicked((p) => (p.includes(h.id) ? p.filter((x) => x !== h.id) : [...p, h.id]))} className="h-6 w-6 accent-[#095751]" /><span className="long-text min-w-0 flex-1 font-medium">{h.name}</span></label></li>
              ))}
            </ul></fieldset>
          <div><Button type="submit" disabled={where === "loading"}>Add to my list</Button></div>
          {formNote && <p role="status" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{formNote}</p>}
        </form>
      </Card>
    </div>
  );
}
