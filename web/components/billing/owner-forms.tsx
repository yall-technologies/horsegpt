"use client";
import { useId, useState, useTransition } from "react";
import { addPlanAction, endPlanAction, invoiceAction, runBillingAction } from "@/app/(app)/barn/billing/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { HorseOptions } from "@/components/horses/horse-options";

export function RunBillingForm({ barn, months }: { barn: string; months: { value: string; label: string }[] }) {
  const id = useId();
  const { result, pending, onSubmit } = useSubmit((fd) => runBillingAction(null, fd));
  return (
    <form onSubmit={onSubmit} className="grid gap-3" aria-label="Make this month's invoices">
      <input type="hidden" name="barn" value={barn} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Month" htmlFor={`${id}-month`}><Select id={`${id}-month`} name="month" defaultValue={months[0]?.value}>{months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</Select></Field>
        <Field label="Days to pay" htmlFor={`${id}-due`} hint="After the end of the month"><TextInput id={`${id}-due`} name="due" inputMode="numeric" defaultValue="15" maxLength={2} aria-describedby={`${id}-due-hint`} /></Field>
      </div>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Working..." : "Make invoices"}</Button></div>
      <Note r={result} />
    </form>
  );
}

export function PlanForm({ barn, clients, horses, today }: { barn: string; clients: { id: string; name: string }[]; horses: { id: string; name: string }[]; today: string }) {
  const id = useId();
  const { result, pending, onSubmit } = useSubmit((fd) => addPlanAction(null, fd));
  if (clients.length === 0) return <p className="text-muted">Add a client to your barn team first (Barn, then Team and chores, role Client). Then you can set their board price here.</p>;
  return (
    <form onSubmit={onSubmit} className="grid gap-3" aria-label="Add a board plan">
      <input type="hidden" name="barn" value={barn} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client" htmlFor={`${id}-client`}><Select id={`${id}-client`} name="client">{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Horse" htmlFor={`${id}-horse`}><Select id={`${id}-horse`} name="horse"><HorseOptions horses={horses} /></Select></Field>
        <Field label="Per month ($)" htmlFor={`${id}-amount`}><TextInput id={`${id}-amount`} name="amount" inputMode="decimal" required autoComplete="off" /></Field>
        <Field label="Starts" htmlFor={`${id}-starts`}><TextInput id={`${id}-starts`} name="starts" type="date" defaultValue={today} /></Field>
      </div>
      <Field label="What it covers" htmlFor={`${id}-desc`} hint="Shows on the invoice"><TextInput id={`${id}-desc`} name="description" defaultValue="Monthly board" maxLength={120} aria-describedby={`${id}-desc-hint`} /></Field>
      <div><Button type="submit" disabled={pending || horses.length === 0}>{pending ? "Saving..." : "Save board plan"}</Button></div>
      {horses.length === 0 && <p className="text-muted">No horses at this barn yet.</p>}
      <Note r={result} />
    </form>
  );
}

export function EndPlan({ plan, label }: { plan: string; label: string }) {
  const { result, pending, onSubmit } = useSubmit((fd) => endPlanAction(null, fd));
  return (
    <form onSubmit={onSubmit} className="inline-flex flex-wrap items-center gap-2">
      <input type="hidden" name="plan" value={plan} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending} aria-label={`End plan: ${label}`}>End plan</Button>
      <Note r={result} />
    </form>
  );
}

// What the barn can do with one invoice, by status.
export function InvoiceActions({ invoice, status, label, today, partPaid, outside }: { invoice: string; status: string; label: string; today: string; partPaid?: boolean; outside?: boolean }) {
  const id = useId();
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (what: string, form: HTMLFormElement | null) => {
    const fd = new FormData(form ?? undefined);
    fd.set("invoice", invoice);
    fd.set("do", what);
    start(async () => {
      try { setResult(await invoiceAction(null, fd)); } catch { setResult({ ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }); }
      setConfirm(false);
    });
  };
  // After "mark paid" the page reloads with the invoice closed: keep the confirmation on screen.
  if (status === "paid" || status === "void") return result ? <Note r={result} /> : null;
  if (status === "draft") {
    return (
      <form onSubmit={(e) => { e.preventDefault(); run("send", e.currentTarget); }} className="flex flex-wrap items-center gap-2" aria-label={`Actions for ${label}`}>
        {outside && <input type="hidden" name="outside" value="1" />}
        <Button type="submit" variant="primary" size="sm" disabled={pending}>Send to client</Button>
        {!confirm ? <Button type="button" variant="danger" size="sm" onClick={() => setConfirm(true)}>Delete draft</Button>
          : <Button type="button" variant="danger" size="sm" disabled={pending} onClick={(e) => run("delete", e.currentTarget.form)}>Tap again to delete</Button>}
        <Note r={result} className="basis-full" />
      </form>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); run("paid", e.currentTarget); }} className="grid gap-2" aria-label={`Actions for ${label}`}>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Day the money came in" htmlFor={`${id}-paid`} className="min-w-0"><TextInput id={`${id}-paid`} name="paid_on" type="date" defaultValue={today} max={today} /></Field>
        <Button type="submit" size="sm" disabled={pending}>Mark paid (cash or check)</Button>
        {partPaid ? null : !confirm ? <Button type="button" variant="danger" size="sm" onClick={() => setConfirm(true)}>Cancel bill</Button>
          : <Button type="button" variant="danger" size="sm" disabled={pending} onClick={(e) => run("cancel", e.currentTarget.form)}>Tap again to cancel</Button>}
      </div>
      <Note r={result} />
    </form>
  );
}
