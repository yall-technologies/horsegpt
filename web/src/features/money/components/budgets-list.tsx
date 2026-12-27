import { Field, Select, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { HorseOptions } from "@/components/horses/horse-options";
import { Bar } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { addBudgetAction } from "../actions/add-budget";
import { changeBudgetAction } from "../actions/change-budget";
import { dropBudgetAction } from "../actions/drop-budget";
import type { Budget } from "../data/budgets";
import { FULL_PCT } from "../config/money-limits";
import type { HorseChoice } from "../domain/book";
import type { Category } from "../domain/categories";
import { dollars } from "../domain/dollars";
import { boxAmount } from "../domain/form";
import { budgetState } from "../domain/money-plan";
import { ActButton } from "./act-button";
import { SaveForm } from "./save-form";

export type BudgetRowView = Budget & { spentCents: number; category: string | null; horse: string | null };
const TONE = { over: "danger", near: "warn", under: "ok" } as const;
const BAR = { over: "danger", near: "warn", under: "teal" } as const;
const SAYS = { over: "Over budget", near: "Nearly used", under: "On track" } as const;

export function AddBudget({ categories, horses, barnId }: { categories: Category[]; horses: HorseChoice[]; barnId: string | null }) {
  return (
    <Sheet label="Add a budget" title="Add a budget">
      <SaveForm action={addBudgetAction} label="Save budget" name="Add a budget">
        <input type="hidden" name="barn" value={barnId ?? ""} />
        <Field label="What it's for" htmlFor="budget-category">
          <Select id="budget-category" name="category" defaultValue="">
            <option value="">All spending</option>
            {categories.filter((c) => c.kind === "expense" && c.active).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
        {horses.length > 0 && (
          <Field label="Which horse" htmlFor="budget-horse">
            <Select id="budget-horse" name="animal" defaultValue=""><option value="">All horses</option><HorseOptions horses={horses} /></Select>
          </Field>
        )}
        <Field label="How often" htmlFor="budget-period">
          <Select id="budget-period" name="period" defaultValue="month"><option value="month">Each month</option><option value="year">Each year</option></Select>
        </Field>
        <Field label="Most to spend ($)" htmlFor="budget-amount"><TextInput id="budget-amount" name="amount" required inputMode="decimal" /></Field>
      </SaveForm>
    </Sheet>
  );
}

export function BudgetList({ rows, nearPercent, canChange }: { rows: BudgetRowView[]; nearPercent: number; canChange: boolean }) {
  return (
    <ul className="grid gap-3">
      {rows.map((b) => {
        const state = budgetState(b.spentCents, b.amountCents, nearPercent);
        const name = [b.category ?? "All spending", b.horse].filter(Boolean).join(", ");
        return (
          <li key={b.id} data-testid="budget" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="long-text min-w-0 flex-1 text-[17px] font-semibold">{name}</h3>
              <Badge tone={TONE[state]}>{SAYS[state]}</Badge>
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="num text-[22px] font-semibold">{dollars(b.spentCents)}</span><span>of</span><span className="num">{dollars(b.amountCents)}</span>
              <span className="text-muted">{b.period === "month" ? "this month" : "this year"}</span>
            </p>
            <Bar pct={(b.spentCents / b.amountCents) * FULL_PCT} label={`${name}: spent`} tone={BAR[state]} />
            <p className="flex flex-wrap gap-x-2 text-[15px]"><span className="num">{dollars(Math.abs(b.amountCents - b.spentCents))}</span><span>{state === "over" ? "over" : "left"}</span></p>
            {canChange && (
              <div className="flex flex-wrap items-start gap-2">
                <Sheet label={<>Change<span className="sr-only">: {name}</span></>} title="Change budget" icon="pencil" variant="secondary">
                  <SaveForm action={changeBudgetAction} label="Save changes" name="Change budget">
                    <input type="hidden" name="id" value={b.id} />
                    <Field label="Most to spend ($)" htmlFor={`budget-amount-${b.id}`}><TextInput id={`budget-amount-${b.id}`} name="amount" required inputMode="decimal" defaultValue={boxAmount(b.amountCents)} /></Field>
                  </SaveForm>
                </Sheet>
                <ActButton action={dropBudgetAction} fields={{ id: b.id }} label="Remove" about={name} sure="Tap again to remove" />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
