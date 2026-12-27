import "server-only";
import { addDays } from "@/lib/care-dates";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { LIST } from "../config/limits";
import type { House } from "./load-house";
import { COLS, type Drive, type HomeDate, type Ride } from "./rows";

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
