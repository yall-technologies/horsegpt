import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Icon } from "@core/ui/icons";
import { longDate } from "@/lib/care-dates";
import { deleteGoalAction } from "../../actions/delete-goal";
import { goalDoneAction } from "../../actions/goal-done";
import { olderGoalDoneAction } from "../../actions/older-goal-done";
import { olderGoalLogAction } from "../../actions/older-goal-log";
import { olderGoalRemoveAction } from "../../actions/older-goal-remove";
import type { OneGoal } from "../../domain/all-goals";
import { appName } from "../../domain/goal-type";
import { ProgressBar } from "../ride/progress-bar";

function GoalCard({ g, horse }: { g: OneGoal; horse?: string }) {
  const id = <input type="hidden" name="id" value={g.id} />;
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-semibold long-text">{g.title}</p>
        <span className="flex flex-wrap gap-2">
          {g.app !== "riding" && <Badge>{appName(g.app)}</Badge>}
          {horse && <Badge tone="teal">{horse}</Badge>}
        </span>
      </div>
      {g.rule && <p className="text-[14px] text-muted">{g.rule}</p>}
      {g.progress ? <ProgressBar pct={g.progress.pct} label={g.title} words={g.progress.words} met={g.progress.met} />
        : <p className="text-[15px] text-muted">Mark it done when you get there.</p>}
      {g.endsOn && <p className="text-[14px] text-muted">Finish by {longDate(g.endsOn)}</p>}
      <div className="flex flex-wrap gap-2">
        {g.log && (
          <form action={olderGoalLogAction}>{id}
            <button type="submit" className="btn btn-primary" disabled={g.log.doneToday}><Icon name={g.log.doneToday ? "check" : "plus"} />{g.log.doneToday ? "Done today" : "Log today"}</button>
          </form>
        )}
        <form action={g.from === "older" ? olderGoalDoneAction : goalDoneAction}>{id}<input type="hidden" name="done" value="1" />
          <button type="submit" className="btn btn-secondary"><Icon name="check" />Mark done</button></form>
        <form action={g.from === "older" ? olderGoalRemoveAction : deleteGoalAction}>{id}
          <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className="btn btn-secondary" /></form>
      </div>
    </Card>
  );
}

export function GoalList({ goals, names, label }: { goals: OneGoal[]; names: Map<string, string>; label: string }) {
  if (!goals.length) return null;
  return (
    <ul className="grid gap-3" aria-label={label}>
      {goals.map((g) => <li key={g.id}><GoalCard g={g} horse={g.animalId ? names.get(g.animalId) : undefined} /></li>)}
    </ul>
  );
}

export function DoneList({ goals, label }: { goals: OneGoal[]; label: string }) {
  if (!goals.length) return null;
  return (
    <ul className="grid gap-2" aria-label={label}>
      {goals.map((g) => (
        <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card p-3">
          <span><Badge tone="ok"><Icon name="check" size={14} />Done</Badge> <span className="font-semibold long-text">{g.title}</span></span>
          <form action={g.from === "older" ? olderGoalDoneAction : goalDoneAction}>
            <input type="hidden" name="id" value={g.id} /><input type="hidden" name="done" value="0" />
            <button type="submit" className="btn btn-secondary">Not done yet</button>
          </form>
        </li>
      ))}
    </ul>
  );
}
