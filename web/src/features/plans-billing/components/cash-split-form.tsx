"use client";
import { useState } from "react";
import { PersonPicker } from "@/components/people/person-picker";
import { Button, Card } from "@core/ui";
import { askForCash } from "../actions/ask-for-cash";
import { useCashForm } from "../hooks/use-cash-form";
import { centsOf, dollarsOf, evenShare, money } from "../domain/cash-money";
import type { PickedPerson } from "../domain/cash-types";
import { CashDone, DollarField, NoteField } from "./cash-fields";

/** Split a bill: pick people, shares start even, any share can be changed. What nobody is asked for is the member's own share. */
export function CashSplitForm({ mostPeople, noteLetters }: { mostPeople: number; noteLetters: number }) {
  const [s, run, busy] = useCashForm(askForCash);
  const [bill, setBill] = useState("");
  const [note, setNote] = useState("");
  const [withMe, setWithMe] = useState(true);
  const [people, setPeople] = useState<PickedPerson[]>([]);
  const [changed, setChanged] = useState<Record<string, string>>({});

  const total = centsOf(bill) ?? 0;
  const even = evenShare(total, people.length, withMe);
  const typed = (p: PickedPerson) => changed[p.handle] ?? (even > 0 ? dollarsOf(even) : "");
  const asked = people.reduce((sum, p) => sum + (centsOf(typed(p)) ?? 0), 0);
  const over = asked > total;
  const ready = total > 0 && people.length > 0 && !over && people.every((p) => centsOf(typed(p)) !== null);
  const add = (p: PickedPerson | null) => { if (p) setPeople((had) => (had.some((x) => x.handle === p.handle) ? had : [...had, p])); };
  const remove = (handle: string) => {
    setPeople((had) => had.filter((x) => x.handle !== handle));
    setChanged(({ [handle]: _gone, ...rest }) => rest);
  };

  if (s.done) return <CashDone text={s.done} again={{ href: "/wallet/split", label: "Split another bill" }} />;
  return (
    <Card>
      <form action={run} className="grid gap-5">
        <DollarField id="cash-total" name="total" label="How much was the bill?" value={bill} onChange={setBill} />
        {people.length < mostPeople
          ? <PersonPicker key={people.length} idPrefix="cash-split" label={people.length ? "Add another person" : "Who is splitting it?"} fieldName="picked" required={false}
              hint={`Type a name, then tap the person. Up to ${mostPeople} people.`} onPick={add} />
          : <p className="text-muted">That&rsquo;s the most people one split can have.</p>}
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-6 w-6 accent-teal" checked={withMe} onChange={(e) => setWithMe(e.target.checked)} />
          <span>Count me in as one of the shares</span>
        </label>
        {people.length > 0 && (
          <ul className="grid gap-3" aria-label="Shares">
            {people.map((p) => (
              <li key={p.handle} className="grid grid-cols-[1fr_auto] items-end gap-2 border-t border-line pt-3">
                <input type="hidden" name="handle" value={p.handle} />
                <DollarField id={`share-${p.handle}`} name="amount" label={`${p.name}'s share`} value={typed(p)} onChange={(v) => setChanged((c) => ({ ...c, [p.handle]: v }))} />
                <Button size="icon" variant="ghost" icon="close" aria-label={`Take ${p.name} off`} onClick={() => remove(p.handle)} />
              </li>
            ))}
          </ul>
        )}
        {total > 0 && people.length > 0 && (
          <p role="status" className={over ? "error-box" : "text-[15px] text-muted"}>
            {over ? `The shares add up to ${money(asked)}, which is more than the bill.` : `You're asking for ${money(asked)} of ${money(total)}. Your share is ${money(total - asked)}.`}
          </p>
        )}
        <NoteField value={note} onChange={setNote} max={noteLetters} />
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <Button type="submit" variant="primary" disabled={busy || !ready}>{busy ? "Asking…" : people.length > 1 ? `Ask ${people.length} people` : "Ask"}</Button>
      </form>
    </Card>
  );
}
