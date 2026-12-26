"use server";
import { todayIn } from "@/lib/care-dates";
import { money } from "@/lib/data/breeding";
import { getTz } from "@core/config/tz";
import { placesWords } from "../domain/directory-query";
import { loadPosted } from "../services/load-posted";
import type { SeasonChoice } from "../domain/season-choice";

const YEAR_DIGITS = 4;

/** The seasons a stallion's side has posted for this year and next, written out for the season box. */
export async function seasonChoices(stallion: string): Promise<SeasonChoice[]> {
  const year = Number(todayIn(await getTz()).slice(0, YEAR_DIGITS));
  const posted = await loadPosted(stallion, [year, year + 1]);
  return posted.rows.map((s) => ({
    year: s.season_year, open: s.is_open,
    words: !s.is_open ? "not taking bookings"
      : [s.fee_cents != null ? money(s.fee_cents) : "fee on request", s.places_left === 0 ? "full, joins the waiting list" : placesWords(s.places_left), s.live_foal ? "live foal guarantee" : null].filter(Boolean).join(", "),
  }));
}
