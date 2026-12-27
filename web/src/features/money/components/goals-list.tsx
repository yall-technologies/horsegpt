import { Field, Select, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { HorseOptions } from "@/components/horses/horse-options";
import { Bar } from "@/components/riding/dialog";
import { longDate } from "@/lib/care-dates";
import { Badge } from "@core/ui/badge";
import { addGoalAction } from "../actions/add-goal";
import { dropGoalAction } from "../actions/drop-goal";
import { finishGoalAction } from "../actions/finish-goal";
import { saveToGoalAction } from "../actions/save-to-goal";
import type { Goal } from "../data/goals";
import { FULL_PCT, WORDS } from "../config/money-limits";
import type { HorseChoice } from "../domain/book";
import { dollars } from "../domain/dollars";
import { monthlyToSave } from "../domain/money-plan";
import { ActButton } from "./act-button";
import { SaveForm } from "./save-form";

export function AddGoal({ horses, barnId }: { horses: HorseChoice[]; barnId: string | null }) {
  return (
    <Sheet label="Add a goal" title="Add a goal" variant="secondary">
      <SaveForm action={addGoalAction} label="Save goal" name="Add a goal">
        <input type="hidden" name="barn" value={barnId ?? ""} />
        <Field label="What you're saving for" htmlFor="goal-name"><TextInput id="goal-name" name="name" required maxLength={WORDS.short} /></Field>
        <Field label="How much you need ($)" htmlFor="goal-amount"><TextInput id="goal-amount" name="amount" required inputMode="decimal" /></Field>
        <Field label="Date you need it (optional)" htmlFor="goal-by"><TextInput id="goal-by" name="by" type="date" /></Field>
        {horses.length > 0 && (
          <Field label="Horse (optional)" htmlFor="goal-horse">
            <Select id="goal-horse" name="animal" defaultValue=""><option value="">No one horse</option><HorseOptions horses={horses} /></Select>
          </Field>
        )}
      </SaveForm>
    </Sheet>
  );
}

function Move({ goal, way }: { goal: Goal; way: "in" | "out" }) {
  const words = way === "in" ? "Set aside" : "Take back";
  return (
    <Sheet label={<>{words}<span className="sr-only">: {goal.name}</span></>} title={words} icon={way === "in" ? "plus" : "close"} variant={way === "in" ? "primary" : "secondary"}>
      <SaveForm action={saveToGoalAction} label={way === "in" ? "Save amount" : "Take it back"} name={words}>
        <p className="text-muted">This is a note to yourself. No money is moved.</p>
        <input type="hidden" name="id" value={goal.id} />
        <input type="hidden" name="way" value={way} />
        <Field label="Amount ($)" htmlFor={`goal-${way}-${goal.id}`}><TextInput id={`goal-${way}-${goal.id}`} name="amount" required inputMode="decimal" /></Field>
      </SaveForm>
    </Sheet>
  );
}

export function GoalList({ goals, horses, today, canChange }: { goals: Goal[]; horses: Map<string, string>; today: string; canChange: boolean }) {
  return (
    <ul className="grid gap-3">
      {goals.map((g) => {
        const monthly = monthlyToSave(g.targetCents, g.savedCents, g.byOn, today);
        const horse = g.animalId ? horses.get(g.animalId) : null;
        return (
          <li key={g.id} data-testid="goal" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="long-text min-w-0 flex-1 text-[17px] font-semibold">{g.name}</h3>
              {g.done ? <Badge tone="ok">Done</Badge> : g.savedCents >= g.targetCents ? <Badge tone="ok">Reached</Badge> : null}
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="num text-[22px] font-semibold">{dollars(g.savedCents)}</span><span>of</span><span className="num">{dollars(g.targetCents)}</span><span className="text-muted">set aside</span>
            </p>
            <Bar pct={(g.savedCents / g.targetCents) * FULL_PCT} label={`${g.name}: set aside`} />
            {(g.byOn || horse) && <p className="flex flex-wrap gap-x-2 text-[15px] text-muted">{g.byOn && <><span>Needed by</span><span>{longDate(g.byOn)}</span></>}{horse && <span className="long-text">{horse}</span>}</p>}
            {!g.done && monthly !== null && <p className="flex flex-wrap gap-x-2"><span>Set aside each month to make it:</span><span className="num font-semibold">{dollars(monthly)}</span></p>}
            {!g.done && g.byOn && g.byOn < today && g.savedCents < g.targetCents && <p>The date has passed.</p>}
            {canChange && (
              <div className="flex flex-wrap items-start gap-2">
                {!g.done && <Move goal={g} way="in" />}
                {!g.done && g.savedCents > 0 && <Move goal={g} way="out" />}
                {!g.done && <ActButton action={finishGoalAction} fields={{ id: g.id }} label="Mark done" about={g.name} sure="Tap again to mark done" />}
                <ActButton action={dropGoalAction} fields={{ id: g.id }} label="Remove" about={g.name} sure="Tap again to remove" />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
