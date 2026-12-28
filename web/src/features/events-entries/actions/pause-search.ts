"use server";
import { pauseSearch } from "../data/searches";
import { after } from "../services/after";
import { id, say, type FormResult } from "../domain/form";

const PAGE = "/events/alerts";

export async function pauseSearchAction(_: FormResult, f: FormData): Promise<FormResult> {
  const s = id(f, "id");
  if (!s) return say(false, "That search wasn't found.");
  const paused = f.get("paused") === "1";
  return after(await pauseSearch(s, paused), paused ? "Paused." : "On again.", PAGE);
}
