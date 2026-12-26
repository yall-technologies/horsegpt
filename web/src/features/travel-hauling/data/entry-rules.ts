import "server-only";
import type { EntryRule } from "../domain/papers";
import { readRows, save } from "./call";

type Row = { state: string; coggins_days: number | null; coggins_words: string; foal_words: string | null; certificate_days: number | null; certificate_words: string; permit_words: string | null; other_words: string | null; source_name: string; source_url: string; checked_on: string };
const COLS = "state,coggins_days,coggins_words,foal_words,certificate_days,certificate_words,permit_words,other_words,source_name,source_url,checked_on";

/** The checked entry rules, all of them or only for these states. */
export async function entryRules(states?: string[]): Promise<{ rules: Map<string, EntryRule>; failed: boolean }> {
  if (states && !states.length) return { rules: new Map(), failed: false };
  const r = await readRows<Row>("entryRules", (sb) => { const q = sb.from("horse_entry_rules").select(COLS).order("state"); return states ? q.in("state", states) : q; });
  return { failed: r.failed, rules: new Map(r.rows.map((x) => [x.state, {
    state: x.state, cogginsDays: x.coggins_days, cogginsWords: x.coggins_words, foalWords: x.foal_words, certificateDays: x.certificate_days, certificateWords: x.certificate_words,
    permitWords: x.permit_words, otherWords: x.other_words, sourceName: x.source_name, sourceUrl: x.source_url, checkedOn: x.checked_on,
  }])) };
}

export const saveEntryRule = (state: string, rule: Record<string, string | number | null>) => save("saveEntryRule", (sb) => sb.rpc("horse_entry_rule_save", { p_state: state, p: rule }));
