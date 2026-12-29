import { addDays } from "../../../../lib/care-dates.ts";
import { soonDaysFor } from "./due-days.ts";
import type { HealthNumbers } from "../data/numbers";

type Due = { horseId: string | null; dueOn: string; category: string; title: string };
const HEALTH = ["vaccine", "deworm", "farrier", "dental", "coggins", "medicine"];

/** The health part of the due list: late, or inside the days Admin set for that kind of care. Pure, unit-tested in tests/unit/horse-health-home.test.mjs. */
export const dueForHealth = <T extends Due>(items: T[], today: string, n: HealthNumbers): T[] =>
  items.filter((i) => HEALTH.includes(i.category) && i.dueOn <= addDays(today, i.category === "medicine" ? 0 : soonDaysFor(i.category, n)));

/** The next thing due for each horse. */
export function nextByHorse<T extends Due>(items: T[]): Map<string, T> {
  const next = new Map<string, T>();
  for (const i of [...items].sort((a, b) => a.dueOn.localeCompare(b.dueOn))) if (i.horseId && HEALTH.includes(i.category) && !next.has(i.horseId)) next.set(i.horseId, i);
  return next;
}
