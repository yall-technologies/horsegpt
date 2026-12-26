"use server";
import type { Help } from "../domain/help";
import { askHelp } from "../services/ask-help";

/** Writes a post from a few notes, or fixes the spelling of what is typed. Nothing is posted. */
export async function helpWrite(job: "write" | "tidy", words: string): Promise<Help> {
  if (job !== "write" && job !== "tidy") return { ok: false, error: "Reload the page and try again." };
  return typeof words === "string" && words.trim() ? askHelp(job, words) : { ok: false, error: "Write a few words first." };
}
