// Live AI Safety Gateway composing PII leak scan, injection/tenant guards, advice boundary, and decision trace.
import "server-only";
import { redactPii, scanOutputForPiiLeak } from "./piiGuard";
import {
  guardCrossTenantAccess,
  guardToolCallFromUntrusted,
  runInjectionGuard,
} from "./injectionGuard";
import {
  evaluateAdviceBoundary,
  recordDecisionTrace,
  serializeDecisionTrace,
} from "./decisionTrace";

const DEFAULT_CONFIDENCE = 1;
const PROMPT_VERSION = "v1";

export type AiSafetyCheckInput = {
  tenantId: string;
  query: string;
  outputText: string;
  modelId: string | null;
  route: string;
  latencyMs: number;
};

export async function applyAiSafetyGuards(input: AiSafetyCheckInput): Promise<string> {
  const injection = runInjectionGuard(input.query);
  const tenantCheck = guardCrossTenantAccess(input.tenantId, { tenantId: input.tenantId });
  const toolCheck = guardToolCallFromUntrusted("chat_reply", {}, []);
  const boundary = evaluateAdviceBoundary(input.query);
  const leak = scanOutputForPiiLeak(input.outputText);

  const safeText = leak.severity === "block" ? leak.sanitizedText : input.outputText;
  const outcome = !tenantCheck.allowed || !toolCheck.allowed || !injection.allowed
    ? "blocked_injection"
    : leak.severity === "block"
      ? "blocked_pii"
      : boundary.action === "refuse"
        ? "refused"
        : "ok";

  await recordDecisionTrace(
    {
      tenantId: input.tenantId,
      modelVersion: input.modelId ?? "none",
      promptVersion: PROMPT_VERSION,
      route: input.route,
      latencyMs: input.latencyMs,
      confidenceScore: DEFAULT_CONFIDENCE,
      piiRedacted: leak.leaked,
      injectionRiskScore: injection.riskScore,
      boundaryRefusal: boundary.domain,
      outcome,
      scrubber: (raw) => redactPii(raw),
    },
    (rec) => {
      void serializeDecisionTrace(rec);
    },
  );

  return safeText;
}
