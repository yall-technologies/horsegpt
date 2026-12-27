import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { mineOnly } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { openFiles } from "@core/data/keep-file";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { LIST } from "../config/limits";
import { COLS, type Care, type Pet } from "./rows";

/** The member's pets and their farms' pets, and the care that is late or coming up. */
export async function loadPets() {
  const [{ sb, userId }, tz, mine, rules] = await Promise.all([db(), getTz(), mineOnly(), liveNumbers(["barnpets_soon_days"])]);
  if (!userId) return null;
  const today = todayIn(tz), pets = await loadRows<Pet>(sb.from("barnpets_animals").select(COLS.pet).or(mine).order("name").limit(LIST.pets));
  const here = pets.rows.filter((p) => p.status === "active" && !p.passed_on), ids = here.map((p) => p.id);
  const [care, photos] = await Promise.all([
    ids.length ? loadRows<Care>(sb.from("barnpets_care").select(COLS.care).in("pet_id", ids).is("closed_at", null).lte("next_due_on", addDays(today, rules.barnpets_soon_days)).order("next_due_on").limit(LIST.soon)) : { rows: [], state: "ok" as const },
    openFiles(pets.rows.map((p) => p.photo_path)),
  ]);
  return {
    today, soonDays: rules.barnpets_soon_days, pets: here, before: pets.rows.filter((p) => p.status !== "active" || p.passed_on), soon: care.rows, photos,
    failed: pets.state === "error" || care.state === "error",
  };
}
export type PetsHome = NonNullable<Awaited<ReturnType<typeof loadPets>>>;
