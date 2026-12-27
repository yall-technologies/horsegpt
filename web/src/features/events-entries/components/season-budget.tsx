import { Field, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { money } from "@/lib/events-core";
import { saveBudgetAction } from "../actions/save-budget";
import { myBudget } from "../data/budget";
import { budgetSums } from "../domain/budget";
import { Line, Section } from "./section";

const DOLLAR = 100;

/** This year's entry fees, so far and booked, against what the member planned to spend. */
export async function SeasonBudget({ year, spent }: { year: number; spent: number }) {
  const { cents, failed } = await myBudget(year);
  const sums = cents === null ? null : budgetSums(spent, cents);
  return (
    <Section id="budget" title={`Your ${year} budget`} sub="Entry fees so far and booked. Scratched entries are left out. Only you see this.">
      {failed ? <Line>Your budget can&apos;t be read right now. Try again in a minute.</Line> : (
        <div className="grid gap-3 rounded-[14px] border border-line bg-card p-4">
          <p className="num">Entries: <strong>{money(spent)}</strong>{cents !== null && <> of {money(cents)}</>}</p>
          {sums && <>
            <progress className="h-3 w-full appearance-none overflow-hidden rounded-full bg-line [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-teal [&::-moz-progress-bar]:bg-teal" max={DOLLAR} value={sums.percent} aria-label={`${sums.percent}% of your budget used`} />
            <p className="font-semibold num">{sums.over > 0 ? `You're ${money(sums.over)} over` : `You have ${money(sums.left)} left`}</p>
          </>}
          <EventForm key={String(cents)} action={saveBudgetAction} hidden={{ year: String(year) }} submit={cents === null ? "Set budget" : "Change budget"} variant="secondary" size="sm">
            <Field label="Budget for the year" htmlFor="sb-budget"><TextInput id="sb-budget" name="budget" inputMode="decimal" placeholder="$" required defaultValue={cents === null ? "" : String(cents / DOLLAR)} /></Field>
          </EventForm>
          {cents !== null && <EventForm action={saveBudgetAction} hidden={{ year: String(year), clear: "1" }} submit="Clear budget" variant="ghost" size="sm" inline />}
        </div>
      )}
    </Section>
  );
}
