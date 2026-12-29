import "server-only";
import { cache } from "react";
import { todayIn } from "@/lib/care-dates";
import { horseGroups } from "@/lib/horse-groups";
import { getTz } from "@core/config/tz";
import { listBreedings } from "./breeding";
import { listHorses } from "./care";

/** My horses by group. A broodmare is a mare or recipient on a breeding from last season to the next. */
export const myHorseGroups = cache(async (keepWhole: boolean = false) => {
  const [horses, breedings, tz] = await Promise.all([listHorses(), listBreedings(), getTz()]);
  const year = Number(todayIn(tz).slice(0, "YYYY".length));
  const broodmares = breedings.rows
    .filter((b) => b.season_year >= year - 1 && b.season_year <= year + 1 && b.status !== "cancelled")
    .flatMap((b) => [b.mare_animal_id, b.recipient_animal_id])
    .filter((id): id is string => Boolean(id));
  return horseGroups(horses.rows, broodmares, keepWhole);
});
