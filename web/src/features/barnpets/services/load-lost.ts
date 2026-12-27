import "server-only";
import { db } from "@core/data/db";
import { openFiles } from "@core/data/keep-file";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { LIST } from "../config/limits";
import { COLS, type Pet } from "./rows";

const DAY = 86_400_000;
/** Pets marked lost in the days Admin keeps them on the list, newest first, in one state when asked. */
export async function loadLost(state: string | null) {
  const [{ sb, userId }, rules] = await Promise.all([db(), liveNumbers(["barnpets_lost_days"])]);
  if (!userId) return null;
  const since = new Date(Date.now() - rules.barnpets_lost_days * DAY).toISOString();
  let ask = sb.from("barnpets_animals").select(COLS.pet).eq("status", "active").is("found_at", null).gte("lost_at", since);
  if (state) ask = ask.eq("lost_state", state);
  const pets = await loadRows<Pet>(ask.order("lost_at", { ascending: false }).limit(LIST.lost));
  return { me: userId, days: rules.barnpets_lost_days, pets: pets.rows, photos: await openFiles(pets.rows.map((p) => p.photo_path)), failed: pets.state === "error" };
}
