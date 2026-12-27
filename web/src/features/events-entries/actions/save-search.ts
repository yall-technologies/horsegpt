"use server";
import { EVENT_KINDS } from "@/lib/events-core";
import { eventDisciplines, listSetting } from "../data/find";
import { saveSearch } from "../data/searches";
import { isNarrowed, readFilters } from "../domain/filters";
import { after } from "../services/after";
import { MIN_NAME, say, text, TEXT, type FormResult } from "../domain/form";

const PAGE = "/events/alerts";

/** The search comes as its own page address and is read again here, so nothing odd is ever saved. */
export async function saveSearchAction(_: FormResult, f: FormData): Promise<FormResult> {
  const params = Object.fromEntries(new URLSearchParams(text(f, "search", TEXT.body)));
  const [disciplines, covers, grounds, groups] = await Promise.all([eventDisciplines(), listSetting("event_covers"), listSetting("event_grounds"), listSetting("event_groups")]);
  const filters = readFilters(params, { disciplines, kinds: EVENT_KINDS, covers, grounds, groups });
  if (!isNarrowed(filters)) return say(false, "Pick at least one filter first, then save the search.");
  const name = text(f, "name");
  if (name.length < MIN_NAME) return say(false, "Give the search a name, like Barrel races near me.");
  return after(await saveSearch(name, filters, f.get("weekly") === "1"), "Search saved. It's under Saved searches.", PAGE);
}
