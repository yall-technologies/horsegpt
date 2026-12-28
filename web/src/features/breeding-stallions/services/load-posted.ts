import "server-only";
import { loadSeasons } from "./load-seasons";
import { placesLeft } from "./places-left";

/** A stallion's posted seasons for these years, soonest first, each with the places still free. */
export async function loadPosted(animalId: string, years: number[]) {
  const seasons = await loadSeasons(animalId);
  const rows = seasons.rows.filter((s) => years.includes(s.season_year)).sort((a, b) => a.season_year - b.season_year);
  return { state: seasons.state, rows: await Promise.all(rows.map(async (s) => ({ ...s, places_left: await placesLeft(animalId, s.season_year) }))) };
}
