// The shared AI gateway (the "LLM Gateway" in Kinnon's architecture: model routing, fallbacks, usage ledger).
// Server-only. Every app that uses AI comes through this door.
import "server-only";

export { pickRoute, type ModelChoice, type Route } from "./model-route";
export { NoModelAvailable } from "./models";
export { presetLabels, listAccountModels, orderPool, type PresetLabels, type ModelList } from "./pool";
export { makeProvider, ProviderRefused, capabilitiesSchema, fitsContext, type Capabilities, type LLMProviderPort, type ProviderConfig, type ProviderKind, type BillingSource } from "./port";
export { monthlyCap, type CapState } from "./month-cost";
export { assertAiAllowed, AiBlocked } from "./assert-ai-allowed";
export { scrubPii } from "./pii-scrub";
export { BACKUP_BADGE, nextProvider } from "./failover";
export { recordUsage, type Usage, type UsageCtx } from "./usage";
export { answer } from "./answer";
export { streamAnswer, type AnswerEvent } from "./stream-answer";
export { readStructured } from "./read-structured";
export { extractJson } from "./extract-json";
export { webSearch, type WebHit, type Recency, type SearchReport } from "./web-search";
export { tool, type ToolSet, type ModelMessage } from "./sdk-types";
export { GRAPH_AI_TOOLS, type GraphAiToolName } from "./tool-registry";
