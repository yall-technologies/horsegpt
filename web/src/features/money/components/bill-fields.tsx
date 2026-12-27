import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import type { Bill } from "../data/bills";
import { WORDS } from "../config/money-limits";
import type { HorseChoice } from "../domain/book";
import type { Category } from "../domain/categories";
import { boxAmount } from "../domain/form";
import { REMIND_MAX_DAYS, REPEATS, REPEAT_KEYS } from "../domain/money-plan";
import { HorsePicks } from "./horse-picks";

export type BillChoices = { categories: Category[]; horses: HorseChoice[]; barnId: string | null; remindDays: number };

/** The boxes for adding or changing a bill to pay. */
export function BillFields({ bill, choices }: { bill?: Bill; choices: BillChoices }) {
  const id = (name: string) => `bill-${name}-${bill?.id ?? "new"}`;
  const categories = choices.categories.filter((c) => c.kind === "expense" && (c.active || c.id === bill?.categoryId));
  return (
    <>
      <input type="hidden" name="id" value={bill?.id ?? ""} />
      <input type="hidden" name="barn" value={choices.barnId ?? ""} />
      <Field label="Who it's from" htmlFor={id("payee")}><TextInput id={id("payee")} name="payee" required maxLength={WORDS.name} defaultValue={bill?.payee} /></Field>
      <Field label="Category" htmlFor={id("category")}>
        <Select id={id("category")} name="category" defaultValue={bill?.categoryId ?? ""}>
          <option value="">No category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount ($)" htmlFor={id("amount")}><TextInput id={id("amount")} name="amount" required inputMode="decimal" defaultValue={boxAmount(bill?.amountCents)} /></Field>
        <Field label="Due day" htmlFor={id("due")}><TextInput id={id("due")} name="due" type="date" required defaultValue={bill?.dueOn} /></Field>
        <Field label="Repeats" htmlFor={id("repeats")}>
          <Select id={id("repeats")} name="repeats" defaultValue={bill?.repeats ?? "none"}>{REPEAT_KEYS.map((k) => <option key={k} value={k}>{REPEATS[k]}</option>)}</Select>
        </Field>
        <Field label="Repeats until (optional)" htmlFor={id("until")}><TextInput id={id("until")} name="until" type="date" defaultValue={bill?.repeatUntil ?? ""} /></Field>
        <Field label="Remind me this many days before" htmlFor={id("remind")}><TextInput id={id("remind")} name="remind" type="number" inputMode="numeric" min={0} max={REMIND_MAX_DAYS} defaultValue={bill?.remindDays ?? choices.remindDays} /></Field>
      </div>
      <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" name="autopay" defaultChecked={bill?.autopay} className="h-6 w-6 accent-[#095751]" /><span>This one pays itself (automatic payment)</span></label>
      <HorsePicks horses={choices.horses} picked={bill?.horses} legend="Horses it's for (optional)" help="The cost is split equally between them." />
      <Field label="Notes (optional)" htmlFor={id("notes")} hint="Don't write bank or card numbers here."><TextArea id={id("notes")} name="notes" maxLength={WORDS.notes} defaultValue={bill?.notes ?? ""} /></Field>
    </>
  );
}
