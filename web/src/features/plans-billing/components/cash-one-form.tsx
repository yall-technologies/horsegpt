"use client";
import { useState } from "react";
import { PersonPicker } from "@/components/people/person-picker";
import { Button, Card } from "@core/ui";
import { askForCash } from "../actions/ask-for-cash";
import { sendCash } from "../actions/send-cash";
import { useCashForm } from "../hooks/use-cash-form";
import { centsOf, money } from "../domain/cash-money";
import { CashDone, DollarField, NoteField } from "./cash-fields";

const WAYS = {
  request: { action: askForCash, who: "Who are you asking?", verb: "Ask for", empty: "Ask for money", busy: "Asking…", href: "/wallet/request", again: "Ask someone else" },
  send: { action: sendCash, who: "Who are you paying?", verb: "Send", empty: "Send money", busy: "Sending…", href: "/wallet/send", again: "Send to someone else" },
} as const;

/** One person, one amount: asking for money or sending it. */
export function CashOneForm({ way, to, mostCents, noteLetters }: { way: keyof typeof WAYS; to: { handle: string; name: string } | null; mostCents: number; noteLetters: number }) {
  const w = WAYS[way];
  const [s, run, busy] = useCashForm(w.action);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const cents = centsOf(amount);
  if (s.done) return <CashDone text={s.done} again={{ href: w.href, label: w.again }} />;
  return (
    <Card>
      <form action={run} className="grid gap-4">
        {to ? (
          <div className="field">
            <span className="font-semibold">{w.who}</span>
            <input type="hidden" name="handle" value={to.handle} />
            <p className="flex flex-wrap items-center gap-2 rounded-[12px] border border-teal bg-soft px-3 py-2">
              <strong>{to.name}</strong><a href={w.href} className="ml-auto inline-flex min-h-11 items-center px-2 font-semibold text-teal-dark underline">Change</a>
            </p>
          </div>
        ) : <PersonPicker idPrefix="cash-to" label={w.who} fieldName="handle" hint="Type a name, then tap the person." />}
        <DollarField id="cash-amount" name="amount" label="How much?" value={amount} onChange={setAmount} hint={`Up to ${money(mostCents)}.`} />
        <NoteField value={note} onChange={setNote} max={noteLetters} />
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <Button type="submit" variant="primary" disabled={busy || !amount.trim()}>{busy ? w.busy : cents === null ? w.empty : `${w.verb} ${money(cents)}`}</Button>
      </form>
    </Card>
  );
}
