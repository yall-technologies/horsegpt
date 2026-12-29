"use server";
import { dropSearch } from "../data/searches";
import { after } from "../services/after";
import { id, say, type FormResult } from "../domain/form";

const PAGE = "/events/alerts";

export async function dropSearchAction(_: FormResult, f: FormData): Promise<FormResult> {
  const s = id(f, "id");
  return s ? after(await dropSearch(s), "Deleted.", PAGE) : say(false, "That search wasn't found.");
}
