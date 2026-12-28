import { itemDay, itemTitle, type NamedExercise, type NamedSession, type PlanItem } from "../../domain/plan-items";
import { WEEKDAYS } from "../../domain/weekdays";

/** One week of a plan in words, day by day. */
export function WeekPreview({ items, exercises, sessions }: { items: PlanItem[]; exercises: NamedExercise[]; sessions: NamedSession[] }) {
  return (
    <ul className="grid gap-1">
      {WEEKDAYS.map((day, n) => ({ day, rows: items.filter((i) => itemDay(i.day) === n) })).filter((d) => d.rows.length).map(({ day, rows }) => (
        <li key={day} className="long-text"><span className="font-semibold">{day}:</span> {rows.map((i) => `${itemTitle(i, exercises, sessions)}, ${i.minutes} min`).join("; ")}</li>
      ))}
    </ul>
  );
}
