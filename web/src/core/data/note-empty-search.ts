import "server-only";
import { after } from "next/server";
import { supabaseServer } from "@core/supabase/server";

export type SearchPlace = "search" | "people" | "events" | "directory" | "market";

/** Keeps the words of a search that found nothing, for the staff list of gaps in our data. Runs after the page is sent and never says who
 *  searched. Call it only when every part of the search answered: a search that broke is not a gap. */
export async function noteEmptySearch(place: SearchPlace, words: string): Promise<void> {
  const sb = await supabaseServer();
  after(async () => {
    const { error } = await sb.rpc("empty_search_note", { p_place: place, p_words: words });
    if (error) console.error("[empty search] not saved:", error.message);
  });
}
