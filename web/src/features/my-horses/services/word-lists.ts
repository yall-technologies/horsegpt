import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { getLang } from "@core/i18n/server";
import type { WordLists } from "../domain/spoken-horse";

// The words list in the member's language and in English (saved free-text fields like colour and breed keep the
// English label until C1/C2 switch them to keys). With the words switch off, both are English.
export async function wordLists(): Promise<{ lang: string; mine: WordLists; en: WordLists }> {
  try {
    const sb = await supabaseServer();
    const [{ data: on }, lang] = await Promise.all([sb.from("feature_switches").select("enabled").eq("key", "my_horses_words_on").maybeSingle(), getLang()]);
    const use = (on as { enabled: boolean } | null)?.enabled === false ? "en" : lang;
    const [mine, en] = await Promise.all([sb.rpc("word_lists", { p_language: use }), use === "en" ? null : sb.rpc("word_lists", { p_language: "en" })]);
    const m = (mine.data ?? {}) as WordLists;
    return { lang: use, mine: m, en: (en?.data ?? m) as WordLists };
  } catch {
    return { lang: "en", mine: {}, en: {} };
  }
}
