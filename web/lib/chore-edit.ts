// What Barn's form for changing a chore starts with. Pure, unit-tested.
export type DayTime = { date: string; time: string | null };
/** One day of a chore, as Barn's list shows it. `shown` is where that day is now, `planned` where the plan has it, `first` where the whole plan starts. */
export type ChoreDay = { repeating: boolean; done: boolean; shown: DayTime; planned?: DayTime; first?: DayTime };

/** A plan the form can't write in its own choices, such as every 2 days or every month, is offered as it is, so saving something else never ends it. */
export const planChoice = (repeat: string | undefined, interval = 1): string =>
  !repeat || repeat === "none" ? "none" : (repeat === "daily" || repeat === "weekly") && interval === 1 ? repeat : "keep";

/** The day and time the form fills in. A plan that goes on repeating keeps its own first day. Made into a single day, it is the day in front of the member; one that is
 *  done keeps its planned day, or it would come up again. */
export function startOf(d: ChoreDay, scope: "once" | "series", choice: string): DayTime {
  if (scope === "once" || !d.repeating) return d.shown;
  if (choice === "none") return d.done ? d.planned ?? d.shown : d.shown;
  return d.first ?? d.shown;
}
