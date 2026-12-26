import "server-only";
import { appSettings } from "@features/my-horses/server";
import { PAPER_WORDS } from "../config/limits";

/** What Admin set for HorseGPT papers and DNA tests. A switch that can't be read counts as off. */
export async function paperRules() {
  const set = await appSettings();
  return { on: set.text("horse_papers_on", "false") === "true", orders: set.text("horse_dna_orders_on", "false") === "true", words: set.text("horse_papers_words", PAPER_WORDS) };
}
