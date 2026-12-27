import "server-only";
import { addDays } from "@/lib/care-dates";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST, WEEK } from "../config/limits";
import type { House } from "./load-house";
import { COLS, type Meal } from "./rows";

/** Meals from today through the week. */
export async function loadMeals(h: House) {
  const { sb } = await db();
  const meals = await loadRows<Meal>(sb.from("homestead_meals").select(COLS.meal).eq("place_id", h.here.id).gte("on_date", h.today).lt("on_date", addDays(h.today, WEEK)).order("on_date").limit(LIST.meals));
  return { meals: meals.rows, failed: meals.state === "error" };
}
