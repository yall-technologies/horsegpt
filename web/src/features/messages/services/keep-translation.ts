import "server-only";
import { supabaseService } from "@core/supabase/service";

// Keeps the server's own translation of a public page update (horsegpt.page_translation_put is server-only, so no
// member can plant text that later followers would read as the page's update). First kept translation wins.
export async function keepTranslation(message: string, lang: string, body: string): Promise<void> {
  const svc = supabaseService();
  if (!svc) return;
  const { error } = await svc.rpc("page_translation_put", { p_message: message, p_lang: lang, p_body: body });
  if (error) console.error("[messages] keep translation:", error.message);
}
