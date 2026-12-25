import "server-only";
import { supabaseService } from "@core/supabase/service";
import { searchHorses } from "@/lib/registry";
import { findResults } from "@/lib/data/results-read";
import type { CleanFact } from "../domain/fact-terms";
import { holdsName, webHorseNames } from "../domain/web-horse";

// True when the registry or our results already have a horse by this name. Throws when either can't be read, so a
// horse we do hold is never made twice because a lookup was down.
async function weHold(name: string): Promise<boolean> {
  const [registry, results] = await Promise.all([searchHorses(name), findResults(name)]);
  if (!results.ok) throw new Error(results.error);
  return holdsName(name, registry) || holdsName(name, results.data.filter((r) => r.kind === "horse"));
}

// After the facts from a web search are saved: a horse we don't hold becomes a horse record nobody has claimed yet, with
// the page it came from. The database refuses thin or conflicting facts. Runs after the answer; never throws.
export async function saveWebHorses(facts: CleanFact[]): Promise<{ made: number }> {
  const sb = supabaseService();
  let made = 0;
  if (!sb) return { made };
  for (const name of webHorseNames(facts)) {
    try {
      if (await weHold(name)) continue;
      const { data, error } = await sb.rpc("svc_web_horse_save", { p_name: name });
      if (error) console.error("web horse", error.message);
      else if (data === "made") made++;
    } catch (e) {
      console.error("web horse not checked", (e as Error).message);
    }
  }
  return { made };
}
