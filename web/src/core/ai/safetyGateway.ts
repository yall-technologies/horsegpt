import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { SafetyEvent } from "./safetyCheck";

const SAID: Record<SafetyEvent["what"], string> = {
  question_blocked: "Someone tried to take over the AI. It got a set reply and the AI was not called.",
  question_cleaned: "A private number was taken out of a question before it was saved or sent to the AI.",
  answer_cleaned: "A private number was taken out of an answer before it was shown.",
  emergency: "A question sounded like a horse emergency. \"Call your vet now\" was shown first.",
};

/** Saves what the chat safety check did to the admin audit log. Never the member's words; never breaks an answer. */
export async function recordSafety(events: readonly SafetyEvent[], conversationId: string | null): Promise<void> {
  const sb = events.length ? supabaseService() : null;
  if (!sb) return;
  const { error } = await sb.from("audit_log").insert(events.map((e) => ({
    action: `ai.${e.what}`, target_kind: "conversation", target_id: conversationId, after: { found: e.details }, reason: SAID[e.what],
  })));
  if (error) console.error("ai safety record", error.message);
}
