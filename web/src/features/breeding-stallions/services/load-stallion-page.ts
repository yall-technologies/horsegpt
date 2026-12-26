import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { getTz } from "@core/config/tz";
import { supabaseServer } from "@core/supabase/server";
import { followNow } from "@features/my-horses/server";
import { todayIn } from "@/lib/care-dates";
import { appSettings } from "@/lib/breeding/settings";
import { loadSeasons } from "./load-seasons";
import { placesLeft } from "./places-left";
import type { Season } from "../domain/bookings-types";
import { stallionDesk } from "./stallion-desk";

type FollowNow = Awaited<ReturnType<typeof followNow>>;
export type StallionAbout = { about: string | null; mare_needs: string | null; shipping_note: string | null; collection_days: string[] | null; order_cutoff_hour: number | null; instant_booking: boolean };
export type PostedSeason = Season & { places_left: number | null };
export type StallionExtras = { details: StallionAbout | null; detailsState: Loaded<StallionAbout>["state"]; seasons: PostedSeason[]; seasonsState: Loaded<Season>["state"]; years: number[]; keeper: boolean; follow: FollowNow | null; instant: boolean; cutoffHour: number };
// Used only when neither he nor the Admin setting names an hour.
const CUTOFF_HOUR = 10;

/** What a member stallion's page shows beyond the directory row: his words, this and next season, and what I may do. */
export async function loadStallionExtras(animalId: string): Promise<StallionExtras> {
  const sb = await supabaseServer();
  const year = Number(todayIn(await getTz()).slice(0, 4));
  const years = [year, year + 1];
  const [details, seasons, desk, settings, who] = await Promise.all([
    loadRows<StallionAbout>(sb.from("stallion_details").select("about,mare_needs,shipping_note,collection_days,order_cutoff_hour,instant_booking").eq("animal_id", animalId).limit(1)),
    loadSeasons(animalId), stallionDesk(animalId), appSettings(), sb.auth.getUser(),
  ]);
  const posted = await Promise.all(seasons.rows.filter((s) => years.includes(s.season_year)).sort((a, b) => a.season_year - b.season_year)
    .map(async (s) => ({ ...s, places_left: await placesLeft(animalId, s.season_year) })));
  const me = who.data.user?.id;
  return {
    details: details.rows[0] ?? null, detailsState: details.state, seasons: posted, seasonsState: seasons.state, years, keeper: desk !== null,
    follow: me && !desk ? await followNow(animalId, me) : null, instant: settings.on("booking_instant_on") && Boolean(details.rows[0]?.instant_booking),
    cutoffHour: details.rows[0]?.order_cutoff_hour ?? settings.number("semen_cutoff_hour", CUTOFF_HOUR),
  };
}
