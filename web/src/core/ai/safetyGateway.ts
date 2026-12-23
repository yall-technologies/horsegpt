import "server-only";
import { supabaseService } from "@core/supabase/service";
import { recordDecisionTrace, serializeDecisionTrace, type DecisionTraceOutcome, type DecisionTraceRecord } from "./decisionTrace";
import type { SafetyEvent } from "./safetyCheck";

const SAID: Record<SafetyEvent["what"], { reason: string; outcome: DecisionTraceOutcome }> = {
  question_blocked: { reason: "Someone tried to take over the AI. It got a set reply and the AI was not called.", outcome: "blocked_injection" },
  question_cleaned: { reason: "A private number was taken out of a question before it was saved or sent to the AI.", outcome: "blocked_pii" },
  answer_cleaned: { reason: "A private number was taken out of an answer before it was shown.", outcome: "blocked_pii" },
  emergency: { reason: "A question sounded like a horse emergency. \"Call your vet now\" was shown first.", outcome: "ok" },
  advice_question: { reason: "A question asked for a dose, or for legal or money advice. The AI answered under its own rules.", outcome: "ok" },
  tool_stopped: { reason: "Something the AI looked up tried to give it orders. It was stopped from changing records.", outcome: "blocked_injection" },
};

export type SafetyContext = { userId: string; conversationId: string | null; model?: string | null; startedAt: number };

/** Saves what the chat safety check did to the admin audit log. Never the member's words; never breaks an answer. */
export async function recordSafety(events: readonly SafetyEvent[], ctx: SafetyContext): Promise<void> {
  const sb = events.length ? supabaseService() : null;
  if (!sb) return;
  for (const e of events) {
    const { reason, outcome } = SAID[e.what];
    const save = async (trace: DecisionTraceRecord) => {
      console.info("ai safety", e.what, serializeDecisionTrace(trace));
      const { error } = await sb.from("audit_log").insert({
        action: `ai.${e.what}`, target_kind: "conversation", target_id: ctx.conversationId, after: { found: e.details, trace }, reason,
      });
      if (error) console.error("ai safety record", error.message);
    };
    await recordDecisionTrace({
      tenantId: ctx.userId, modelVersion: ctx.model ?? "none", promptVersion: "chat.system", route: "/api/chat",
      latencyMs: Date.now() - ctx.startedAt, confidenceScore: 1, piiRedacted: outcome === "blocked_pii", injectionRiskScore: 0,
      boundaryRefusal: "none", outcome,
    }, save);
  }
}
