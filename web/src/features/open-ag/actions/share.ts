"use server";
import type { Words } from "@core/forms/problems";
import { after, saveRow } from "@core/data/rows";
import { id, say, text, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const WEB = /^https:\/\/[^ ]+$/, WORDS: Words = [[/row-level security/, "This circle is closed, or you're not in it any more."]];
/** Shares something with a circle: a few words, and a web page when there is one. `find_id` ties it to a checked find. */
export async function share(_: FormResult, f: FormData): Promise<FormResult> {
  const circle = id(f, "circle_id"), title = text(f, "title", FIELD.title), url = words(f, "url", FIELD.url);
  if (!circle) return say(false, "Pick a circle.");
  if (!title) return say(false, "Say what it is.");
  if (url && !WEB.test(url)) return say(false, "Web addresses start with https://");
  return after(await saveRow("open_ag_circle_items", null, { circle_id: circle, find_id: id(f, "find_id"), title, body: words(f, "body", FIELD.body), url }, WORDS), "Shared with the circle.", "/knowledge/open-ag/circles/[id]");
}
