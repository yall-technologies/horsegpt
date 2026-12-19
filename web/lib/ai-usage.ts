import "server-only";
import { supabaseService } from "@core/supabase/service";
import { capUsd, estimateCostUsd, modelName } from "@/lib/ai-cost";

// Every model call writes one row to horsegpt.ai_usage (admin "AI and cost" reads it) and the monthly cap
// reads the sum. Never breaks an answer: errors are only logged.
export type UsageCtx = { userId?: string | null; conversationId?: string | null };
export type Usage = { label: string; route: string; job: string; inputTokens?: number; outputTokens?: number; ms: number; outcome?: "ok" | "backup" | "failed" | "stopped"; costUsd?: number; inChars?: number; outChars?: number };

export async function recordUsage(u: Usage, ctx: UsageCtx = {}) {
  const sb = supabaseService();
  if (!sb) return;
  let input = Math.round(u.inputTokens ?? 0), output = Math.round(u.outputTokens ?? 0);
  // Some model doors report no token counts. Then record an estimate (about 4 characters a token) so cost is never a silent $0.
  if (input === 0 && output === 0 && u.outcome !== "failed") { input = Math.ceil((u.inChars ?? 0) / 4); output = Math.ceil((u.outChars ?? 0) / 4); }
  const { error } = await sb.from("ai_usage").insert({
    user_id: ctx.userId ?? null, conversation_id: ctx.conversationId ?? null,
    job: `${u.job}:${u.route}`.slice(0, 30), provider: /^ollama/.test(u.label) ? "ollama" : "other", model: modelName(u.label).slice(0, 120),
    input_tokens: input, output_tokens: output, cost_usd: u.costUsd ?? estimateCostUsd(u.label, input, output),
    outcome: u.outcome ?? "ok", ms: Math.round(u.ms),
  });
  if (error) console.error("ai usage record", error.message);
}

// This month's cost against the cap. paused = true stops new answers.
export async function monthlyCap(): Promise<{ paused: boolean; spent: number; cap: number }> {
  const sb = supabaseService();
  if (!sb) return { paused: false, spent: 0, cap: capUsd(null) };
  const [{ data: sw }, { data: spent, error }] = await Promise.all([
    sb.from("feature_switches").select("value,enabled").eq("key", "ai_monthly_cap_usd").maybeSingle(),
    sb.rpc("svc_ai_month_cost"),
  ]);
  const cap = capUsd(sw?.enabled ? sw.value : null);
  if (error) { console.error("ai month cost", error.message); return { paused: false, spent: 0, cap }; }
  const total = Number(spent ?? 0);
  return { paused: total >= cap, spent: total, cap };
}
