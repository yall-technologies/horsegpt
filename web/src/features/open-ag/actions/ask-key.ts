"use server";
import type { Words } from "@core/forms/problems";
import { after, saveRow } from "@core/data/rows";
import { say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const WORDS: Words = [[/row-level security/, "Only an adult can ask for a key."]];
export async function askKey(_: FormResult, f: FormData): Promise<FormResult> {
  const app = text(f, "app_name", FIELD.app), use = text(f, "what_for", FIELD.use);
  if (!app || !use) return say(false, "Fill in the program's name and what it will do.");
  return after(await saveRow("open_ag_key_asks", null, { app_name: app, what_for: use }, WORDS), "Sent. You'll be told when it's answered.", "/knowledge/open-ag");
}
