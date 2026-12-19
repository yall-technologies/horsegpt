import "server-only";
import { supabaseService } from "@core/supabase/service";
import { parseLanguages } from "../domain/translation";

// The languages members can translate into (Admin setting messages_translate_languages). A failed read offers none.
export async function translateLanguages(): Promise<string[]> {
  try {
    const sb = supabaseService();
    if (!sb) return [];
    const { data } = await sb.from("system_settings").select("value").eq("key", "messages_translate_languages").maybeSingle();
    return parseLanguages((data as { value: unknown } | null)?.value);
  } catch {
    return [];
  }
}
