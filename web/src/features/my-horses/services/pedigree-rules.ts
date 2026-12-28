import "server-only";
import { PEDIGREE } from "../config/limits";
import { appSettings } from "./app-settings";

/** What Admin set for the pedigree and compare screens. */
export async function pedigreeRules() {
  const set = await appSettings();
  const most = set.number("horse_pedigree_most", PEDIGREE.most);
  return { most, first: Math.min(most, set.number("horse_pedigree_first", PEDIGREE.first)), siblings: set.number("horse_siblings_shown", PEDIGREE.siblings),
    compare: set.number("horse_compare_max", PEDIGREE.compare),
    named: set.text("horse_named_pages_on", "true") !== "false" };
}
