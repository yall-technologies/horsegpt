// The member's own lists an action may have to look in, read with their own sign-in, only when one needs them.
import "server-only";
import { listCalendar } from "@/lib/data/calendar";
import { myListings } from "@/lib/data/market";
import { listGoals } from "@/lib/data/ride";
import { listStock } from "@/lib/data/stock";
import { addDays } from "@/lib/care-dates";
import type { Loaders } from "../../domain/guided/actions";

// The same window the calendar actions look in.
const BACK_DAYS = 60, AHEAD_DAYS = 365, MOST_ITEMS = 500;

export function actLoaders(today: string, tz: string): Loaders {
  return {
    calendar: async () => {
      const { rows, failed } = await listCalendar(addDays(today, -BACK_DAYS), addDays(today, AHEAD_DAYS), tz, {}, { includeOverdue: true, limit: MOST_ITEMS });
      return failed ? null : rows.map((r) => ({ id: r.id, title: r.title, kind: r.kind, on: r.on, horseIds: r.animalIds }));
    },
    goals: async () => {
      const { rows, failed } = await listGoals();
      return failed ? null : rows.filter((g) => !g.done_at).map((g) => g.title);
    },
    ads: async () => {
      const { rows, state } = await myListings();
      return state === "ok" ? rows.map((a) => a.title) : null;
    },
    tags: async () => {
      const { rows, state } = await listStock();
      return state === "error" ? null : rows.map((s) => s.tag);
    },
  };
}
