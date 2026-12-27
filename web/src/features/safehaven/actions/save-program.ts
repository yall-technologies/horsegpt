"use server";
import { US_STATES } from "@core/config/states";
import { after, runDoor } from "@core/data/rows";
import type { Words } from "@core/forms/problems";
import { id, say, text, ticked, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, NEED } from "../config/limits";

const WORDS: Words = [[/HG_BAD_VALUE: reason/, "Say why, in a few more words."]];
const WEB = /^https?:\/\/[^ ]+$/;
/** An admin adds or changes a program that helps owners. The database checks that they're an admin and logs it. */
export async function saveProgram(_: FormResult, f: FormData): Promise<FormResult> {
  const picked = f.getAll("needs"), needs = keysOf(NEED).filter((n) => picked.includes(n)), typed = text(f, "states", FIELD.does).toUpperCase().split(/[\s,;]+/).filter(Boolean), known = new Set(US_STATES.map(([c]) => c));
  const name = text(f, "name", FIELD.program), does = text(f, "what_it_does", FIELD.does), source = text(f, "source_url", FIELD.url), url = words(f, "url", FIELD.url);
  if (!name || !does || !needs.length) return say(false, "Fill in the name, what it helps with and what it does.");
  if (!typed.every((s) => known.has(s))) return say(false, "Type states as two letters, like TX, OK.");
  if (!WEB.test(source) || (url && !WEB.test(url))) return say(false, "Web addresses start with https://");
  return after(await runDoor("safe_program_save", {
    p_id: id(f, "id"), p_name: name, p_needs: needs, p_states: typed, p_what: does, p_how: words(f, "how_to_ask", FIELD.does), p_url: url, p_source: source, p_active: ticked(f, "active"), p_reason: text(f, "reason", FIELD.reason),
  }, WORDS), "Saved and logged.", "/rescue/help");
}
