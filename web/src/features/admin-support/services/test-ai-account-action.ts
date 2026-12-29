"use server";
import { testAccount } from "@core/ai";
import { supabaseService } from "@core/supabase/service";
import { isAdminNow } from "../server/admin";
import { testWords } from "../domain/ai-test-words";
import { accountSeat } from "./ai-account-seat";

/** Admin "Test connection": one tiny question to one saved model on one saved account. Uses the saved address and key. */
export async function testAiAccountAction(account: string, model: string): Promise<{ ok: boolean; words: string }> {
  if (!(await isAdminNow())) return { ok: false, words: "Only an admin can do that. Sign in again." };
  const [seat, found] = await Promise.all([
    accountSeat(account),
    supabaseService()?.from("ai_models").select("model_id, ai_preset_models(preset_slug, timeout_ms)").eq("id", model).eq("account_id", account).maybeSingle(),
  ]);
  if ("reason" in seat) return { ok: false, words: seat.reason };
  const row = found?.data as { model_id: string; ai_preset_models: { preset_slug: string; timeout_ms: number | null }[] } | null | undefined;
  if (!row) return { ok: false, words: "That model isn't on this account. Reload the page." };
  const embeds = row.ai_preset_models.some((p) => p.preset_slug === "embed");
  // The shortest wait it has in any preset, so a test never passes where a member's question would be moved on.
  const waits = row.ai_preset_models.flatMap((p) => p.timeout_ms ?? []);
  return testWords(await testAccount({ ...seat, model: row.model_id, embeds, timeoutMs: waits.length ? Math.min(...waits) : undefined }));
}
