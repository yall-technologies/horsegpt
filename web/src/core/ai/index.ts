// The shared AI gateway (the "LLM Gateway" in Kinnon's architecture: model routing, fallbacks, usage ledger).
// Server-only. Every app that uses AI comes through this door.
import "server-only";

export { pickRoute, type ModelChoice, type Route } from "./model-route";
export { NoModelAvailable } from "./models";
export { AI_NOT_NOW } from "./plain-off";
export { aiReady, isOwnHost, isOwnModel, noAiNow, type AiJob } from "./pool";
export { presetLabels, listAccountModels, testAccount, orderPool, checkPlatformKeys, type PresetLabels, type ModelList, type AccountTest } from "./pool";
export { makeProvider, ProviderRefused, capabilitiesSchema, fitsContext, type Capabilities, type LLMProviderPort, type ProviderConfig, type ProviderKind, type BillingSource } from "./port";
export { monthlyCap, type CapState } from "./month-cost";
export { assertAiAllowed, AiBlocked } from "./assert-ai-allowed";
export { scrubPii } from "./pii-scrub";
export {
  redactPii,
  scanOutputForPiiLeak,
  isValidLuhn,
  isValidAbaRouting,
  type PiiCategory,
  type PiiFinding,
  type PiiGuardOptions,
  type PiiRedactionResult,
  type PiiLeakSeverity,
  type PiiLeakScanResult,
} from "./piiGuard";
export {
  UNTRUSTED_DATA_POLICY_HEADER,
  tagUntrustedData,
  detectPromptInjection,
  guardToolCallFromUntrusted,
  guardCrossTenantAccess,
  runInjectionGuard,
  type UntrustedSourceKind,
  type InjectionSignal,
  type InjectionDetectionResult,
  type ToolCallGuardResult,
  type CrossTenantGuardResult,
  type InjectionGuardReport,
} from "./injectionGuard";
export {
  evaluateAdviceBoundary,
  createDecisionTrace,
  serializeDecisionTrace,
  recordDecisionTrace,
  type AdviceDomain,
  type AdviceAction,
  type AdviceBoundaryResult,
  type TraceToolCall,
  type DecisionTraceOutcome,
  type DecisionTraceInput,
  type DecisionTraceRecord,
  type DecisionTraceSink,
} from "./decisionTrace";
export { BACKUP_BADGE } from "./failover";
export { recordUsage, type Usage, type UsageCtx } from "./usage";
export { answer } from "./answer";
export { answerRoute } from "./live-dials";
export { streamAnswer, type AnswerEvent } from "./stream-answer";
export { readStructured } from "./read-structured";
export { extractJson } from "./extract-json";
export { embedTexts } from "./embed-texts";
export { webSearch, type WebHit, type Recency, type SearchReport } from "./web-search";
export { tool, type ToolSet, type ModelMessage } from "./sdk-types";
export { GRAPH_AI_TOOLS, type GraphAiToolName } from "./tool-registry";
export { recordSafety } from "./safetyGateway";
export { guardTools } from "./guardTools";
export { searchWords } from "./search-words";
export { checkQuestion, cleanAnswer, SafeAnswer } from "./safetyCheck";
