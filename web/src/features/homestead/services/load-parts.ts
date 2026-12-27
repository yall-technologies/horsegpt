import "server-only";
import { addDays } from "@/lib/care-dates";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { choices } from "@core/forms/show";
import { liveNumbers, liveText } from "@core/policy/live";
import { LIST, WEEK } from "../config/limits";
import type { House } from "./load-house";
import { COLS, type Allowance, type Chore, type Drive, type HomeDate, type HomeList, type Item, type Meal, type Ride } from "./rows";

/** The household's lists still in use, with what is on them. */
export async function loadLists(h: House) {
  const [{ sb }, aisles] = await Promise.all([db(), liveText("homestead_aisles")]);
  const lists = await loadRows<HomeList>(sb.from("homestead_lists").select(COLS.list).eq("place_id", h.here.id).is("closed_at", null).order("created_at", { ascending: false }).limit(LIST.lists));
  const ids = lists.rows.map((l) => l.id);
  const items = ids.length ? await loadRows<Item>(sb.from("homestead_items").select(COLS.item).in("list_id", ids).order("created_at").limit(LIST.items)) : { rows: [], state: "ok" as const };
  return { lists: lists.rows, items: items.rows, aisles: choices(aisles), failed: lists.state === "error" || items.state === "error" };
}
/** Meals from today through the week. */
export async function loadMeals(h: House) {
  const { sb } = await db();
  const meals = await loadRows<Meal>(sb.from("homestead_meals").select(COLS.meal).eq("place_id", h.here.id).gte("on_date", h.today).lt("on_date", addDays(h.today, WEEK)).order("on_date").limit(LIST.meals));
  return { meals: meals.rows, failed: meals.state === "error" };
}
/** Chores still to do or waiting for a yes, and the allowance lines the database lets this member see. */
export async function loadChores(h: House) {
  const { sb } = await db();
  const [chores, allowance] = await Promise.all([
    loadRows<Chore>(sb.from("homestead_chores").select(COLS.chore).eq("place_id", h.here.id).is("closed_at", null).order("due_on").limit(LIST.chores)),
    loadRows<Allowance>(sb.from("homestead_allowance").select(COLS.allowance).eq("place_id", h.here.id).order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIST.allowance)),
  ]);
  return { chores: chores.rows, allowance: allowance.rows, failed: chores.state === "error" || allowance.state === "error" };
}
/** Dates, bills and rides. `soon` keeps to the days Admin picks. A driver's days come from their own door, with no place or time. */
export async function loadDates(h: House, soon: boolean) {
  const [{ sb }, rules] = await Promise.all([db(), liveNumbers(["homestead_soon_days"])]);
  const until = addDays(h.today, rules.homestead_soon_days);
  let ask = sb.from("homestead_dates").select(COLS.date).eq("place_id", h.here.id).is("done_at", null), rideAsk = sb.from("homestead_rides").select(COLS.ride).eq("place_id", h.here.id).is("done_at", null).gte("on_date", h.today);
  if (soon) { ask = ask.lte("due_on", until); rideAsk = rideAsk.lte("on_date", until); }
  const [dates, rides, drives] = await Promise.all([
    loadRows<HomeDate>(ask.order("due_on").limit(LIST.dates)), loadRows<Ride>(rideAsk.order("on_date").limit(LIST.rides)), sb.rpc("home_my_drives"),
  ]);
  const seen = new Set(rides.rows.map((r) => r.id));
  return {
    days: rules.homestead_soon_days, dates: dates.rows, rides: rides.rows, drives: ((drives.data ?? []) as Drive[]).filter((d) => !seen.has(d.ride_id) && (!soon || d.on_date <= until)),
    failed: dates.state === "error" || rides.state === "error" || Boolean(drives.error),
  };
}
