import "server-only";
import { supabaseService } from "@core/supabase/service";
import { capUsd, estimateCostUsd } from "./cost";
import type { BillingSource } from "./port";
import { reportAccount } from "./pool/report";

// Every model call writes one row to horsegpt.ai_usage (admin "AI and cost" reads it) and the monthly cap
// (month-cost.ts) reads the sum. Never breaks an answer: errors are only logged.
const BARE_4 = 4;
const BARE_30 = 30;
const MODEL_CHARS = 120;
const LABEL_CHARS = 60; // the same bounds as ai_accounts.label and ai_models.model_id, so a saved name always fits
export type UsageCtx = { userId?: string | null; conversationId?: string | null };
/** provider = the account's name in Admin; model = the model's own id, never joined with anything. */
export type Usage = { provider: string; model: string; route: string; job: string; inputTokens?: number; outputTokens?: number; ms: number; outcome?: "ok" | "backup" | "failed" | "stopped"; costUsd?: number; inChars?: number; outChars?: number; billing?: BillingSource; account?: string };

export async function recordUsage(u: Usage, ctx: UsageCtx = {}) {
  // Every try also feeds its account's circuit breaker (a stop by the member counts neither way).
  if (u.account && u.outcome !== "stopped") await reportAccount(u.account, u.outcome !== "failed");
  const sb = supabaseService();
  if (!sb) return;
  let input = Math.round(u.inputTokens ?? 0), output = Math.round(u.outputTokens ?? 0);
  // Some model doors report no token counts. Then record an estimate (about 4 characters a token) so cost is never a silent $0.
  if (input === 0 && output === 0 && u.outcome !== "failed") { input = Math.ceil((u.inChars ?? 0) / BARE_4); output = Math.ceil((u.outChars ?? 0) / BARE_4); }
  const { error } = await sb.from("ai_usage").insert({
    user_id: ctx.userId ?? null, conversation_id: ctx.conversationId ?? null,
    job: `${u.job}:${u.route}`.slice(0, BARE_30), provider: u.provider.slice(0, BARE_30), provider_label: u.provider.slice(0, LABEL_CHARS), model: u.model.slice(0, MODEL_CHARS),
    input_tokens: input, output_tokens: output, cost_usd: u.costUsd ?? estimateCostUsd(u.model, input, output),
    outcome: u.outcome ?? "ok", ms: Math.round(u.ms),
  });
  if (error) console.error("ai usage record", error.message);
}
