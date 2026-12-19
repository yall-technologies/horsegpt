// How often a scheduled message goes out.
export type Repeat = "none" | "daily" | "weekly" | "monthly";
export const REPEATS: { key: Repeat; label: string }[] = [
  { key: "none", label: "Once" }, { key: "daily", label: "Every day" }, { key: "weekly", label: "Every week" }, { key: "monthly", label: "Every month" },
];
// "Remind me" choices in hours.
export const REMIND_HOURS: { hours: number; label: string }[] = [
  { hours: 1, label: "In 1 hour" }, { hours: 3, label: "In 3 hours" }, { hours: 24, label: "Tomorrow" }, { hours: 168, label: "Next week" },
];
