import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { TITLES } from "../config/limits";
import { kindList } from "../domain/milestone";
import { appSettings } from "./app-settings";

/** The titles a horse has won, newest first: milestones of the kinds Admin counts as titles. */
export async function loadTitles(animalId: string): Promise<{ id: string; title: string }[]> {
  const set = await appSettings();
  const kinds = kindList(set.text("horse_title_kinds", TITLES.kinds));
  const most = set.number("horse_titles_shown", TITLES.shown);
  if (!kinds.length || most < 1) return [];
  const sb = await supabaseServer();
  return (await loadRows<{ id: string; title: string }>(sb.from("horse_milestones").select("id,title").eq("animal_id", animalId).in("kind", kinds).order("happened_on", { ascending: false }).limit(most))).rows;
}
