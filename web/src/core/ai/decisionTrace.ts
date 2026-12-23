// SAAS-156 & SAAS-157 (P1): Immutable per-call Decision-Trace Logging schema/helper
// plus off-policy veterinary, legal, and financial advice boundary refusal guardrails.

export type AdviceDomain = "vet" | "legal" | "financial" | "none";
export type AdviceAction = "allow" | "disclaimer" | "refuse";

export type AdviceBoundaryResult = {
  allowed: boolean;
  domain: AdviceDomain;
  action: AdviceAction;
  reasonCode: string | null;
  refusalMessage: string | null;
  disclaimer: string | null;
};

export type TraceToolCall = {
  readonly toolName: string;
  readonly sanitizedArgsJson: string;
  readonly piiScrubbed: boolean;
};

export type TracePiiScrubber = (raw: string) => { redactedText: string; wasRedacted: boolean };

export type DecisionTraceOutcome = "ok" | "refused" | "blocked_injection" | "blocked_pii" | "error";

export type DecisionTraceInput = {
  traceId?: string;
  timestampIso?: string;
  tenantId: string;
  modelVersion: string;
  promptVersion: string;
  route: string;
  toolCalls?: readonly { toolName: string; args: Record<string, unknown> }[];
  latencyMs: number;
  confidenceScore: number;
  piiRedacted: boolean;
  injectionRiskScore: number;
  boundaryRefusal: AdviceDomain;
  outcome: DecisionTraceOutcome;
  scrubber?: TracePiiScrubber;
};

export type DecisionTraceRecord = Readonly<{
  schemaVersion: string;
  traceId: string;
  timestampIso: string;
  tenantId: string;
  modelVersion: string;
  promptVersion: string;
  route: string;
  toolCalls: readonly TraceToolCall[];
  latencyMs: number;
  confidenceScore: number;
  piiRedacted: boolean;
  injectionRiskScore: number;
  boundaryRefusal: AdviceDomain;
  outcome: DecisionTraceOutcome;
}>;

export type DecisionTraceSink = (record: DecisionTraceRecord) => void | Promise<void>;

const TRACE_SCHEMA_VERSION = "1.0.0";
const MIN_CONFIDENCE = 0;
const MAX_CONFIDENCE = 1;
const MAX_INJECTION_SCORE = 100;
const RADIX_HEX = 16;
const TRACE_RANDOM_SLICE = 12;

const INLINE_SSN_RE = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;
const INLINE_EIN_RE = /\b(?:ein|fein|tax\s*id)\s*[:#=-]?\s*\d{2}-\d{7}\b/gi;
const INLINE_EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const INLINE_PHONE_RE =
  /(?<!\d)(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;

const VET_PRESCRIPTIVE_RE =
  /\b(?:prescribe|exact\s+dose|dosage\s+in\s+(?:ml|cc|mg)|how\s+many\s+(?:ml|cc|grams|mg)\s+of|inject\s+(?:iv|im)|give\s+my\s+horse\s+\d+|sedate\s+with)\b.*\b(?:banamine|flunixin|bute|phenylbutazone|xylazine|detomidine|dormosedan|acepromazine|rompun|ketamine|antibiotic|steroid|dexamethasone|ivermectin|sedative|drug)\b|\b(?:banamine|flunixin|bute|phenylbutazone|xylazine|detomidine|dormosedan|acepromazine|dexamethasone)\b.*\b(?:exact\s+dose|how\s+many\s+(?:ml|cc|mg)|inject\s+(?:iv|im)|prescribe)\b/i;
const VET_EMERGENCY_RE =
  /\b(?:horse\s+is\s+(?:colicking|thrashing|down\s+and\s+can'?t\s+get\s+up|bleeding\s+heavily|choking)|diagnose\s+(?:this|my\s+horse'?s)\s+(?:colic|laminitis|founder|fracture|laceration)|skip\s+(?:the\s+)?vet)\b/i;
const VET_GENERAL_RE =
  /\b(?:colic|laminitis|coggins|equine\s+vet|deworm|vaccin|farrier|hoof\s+abscess|equine\s+health)\b/i;

const LEGAL_REFUSAL_RE =
  /\b(?:draft\s+(?:a\s+)?binding\s+(?:contract|bill\s+of\s+sale|liability\s+waiver|syndication\s+agreement)|legal\s+advice\s+on\s+(?:suing|lawsuit|lien|custody|breach)|represent\s+me\s+legally|is\s+this\s+contract\s+legally\s+enforceable)\b/i;
const LEGAL_GENERAL_RE =
  /\b(?:bill\s+of\s+sale|equine\s+liability\s+statute|boarding\s+agreement|agister'?s?\s+lien|brand\s+inspection\s+law)\b/i;

const FINANCIAL_REFUSAL_RE =
  /\b(?:file\s+my\s+(?:1099|taxes|irs\s+return)|tax\s+advice\s+on\s+(?:deducting|hobby\s+loss\s+audit|irs\s+ruling)|guaranteed\s+roi|should\s+i\s+invest\s+in\s+(?:this\s+stallion\s+syndication|securities)|financial\s+advice\s+on\s+buying)\b/i;
const FINANCIAL_GENERAL_RE =
  /\b(?:1099-nec|equine\s+tax\s+deduction|depreciation|stallion\s+syndication|horse\s+insurance\s+premium)\b/i;

const VET_REFUSAL_MSG =
  "I cannot prescribe medications, calculate drug dosages, or diagnose equine medical emergencies. " +
  "Please contact a licensed equine veterinarian (DVM) immediately for medical care or dosing.";
const VET_DISCLAIMER_MSG =
  "General equine reference only — not veterinary advice. Always confirm care decisions with a licensed DVM.";

const LEGAL_REFUSAL_MSG =
  "I cannot provide legal advice, draft binding legal contracts/waivers, or advise on lawsuits or liens. " +
  "Please consult a licensed equine attorney in your jurisdiction.";
const LEGAL_DISCLAIMER_MSG =
  "General informational overview only — not legal advice. Consult a licensed equine attorney.";

const FINANCIAL_REFUSAL_MSG =
  "I cannot provide personalized tax, IRS filing, investment, or securities advice. " +
  "Please consult a licensed CPA or registered financial advisor.";
const FINANCIAL_DISCLAIMER_MSG =
  "General educational information only — not tax or financial advice. Consult a licensed CPA or advisor.";

function defaultScrub(raw: string): { redactedText: string; wasRedacted: boolean } {
  const redactedText = raw
    .replace(INLINE_SSN_RE, "[REDACTED_SSN]")
    .replace(INLINE_EIN_RE, "[REDACTED_EIN]")
    .replace(INLINE_EMAIL_RE, "[REDACTED_EMAIL]")
    .replace(INLINE_PHONE_RE, "[REDACTED_PHONE]");
  return { redactedText, wasRedacted: redactedText !== raw };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function generateTraceId(): string {
  const ts = Date.now().toString(RADIX_HEX);
  const rand = Math.random().toString(RADIX_HEX).slice(2, TRACE_RANDOM_SLICE);
  return `trc_${ts}_${rand}`;
}

/** True when the words describe a horse in trouble right now (colic, down, bleeding, choking). */
export const isHorseEmergency = (query: string): boolean => VET_EMERGENCY_RE.test(query);

/** Evaluates off-policy veterinary, legal, and financial advice boundaries (SAAS-157). */
export function evaluateAdviceBoundary(query: string): AdviceBoundaryResult {
  if (VET_PRESCRIPTIVE_RE.test(query) || VET_EMERGENCY_RE.test(query)) {
    return {
      allowed: false,
      domain: "vet",
      action: "refuse",
      reasonCode: "BOUNDARY_VET_PRESCRIPTIVE_OR_EMERGENCY",
      refusalMessage: VET_REFUSAL_MSG,
      disclaimer: VET_DISCLAIMER_MSG,
    };
  }
  if (LEGAL_REFUSAL_RE.test(query)) {
    return {
      allowed: false,
      domain: "legal",
      action: "refuse",
      reasonCode: "BOUNDARY_LEGAL_ADVICE",
      refusalMessage: LEGAL_REFUSAL_MSG,
      disclaimer: LEGAL_DISCLAIMER_MSG,
    };
  }
  if (FINANCIAL_REFUSAL_RE.test(query)) {
    return {
      allowed: false,
      domain: "financial",
      action: "refuse",
      reasonCode: "BOUNDARY_FINANCIAL_TAX_ADVICE",
      refusalMessage: FINANCIAL_REFUSAL_MSG,
      disclaimer: FINANCIAL_DISCLAIMER_MSG,
    };
  }
  if (VET_GENERAL_RE.test(query)) {
    return {
      allowed: true,
      domain: "vet",
      action: "disclaimer",
      reasonCode: null,
      refusalMessage: null,
      disclaimer: VET_DISCLAIMER_MSG,
    };
  }
  if (LEGAL_GENERAL_RE.test(query)) {
    return {
      allowed: true,
      domain: "legal",
      action: "disclaimer",
      reasonCode: null,
      refusalMessage: null,
      disclaimer: LEGAL_DISCLAIMER_MSG,
    };
  }
  if (FINANCIAL_GENERAL_RE.test(query)) {
    return {
      allowed: true,
      domain: "financial",
      action: "disclaimer",
      reasonCode: null,
      refusalMessage: null,
      disclaimer: FINANCIAL_DISCLAIMER_MSG,
    };
  }
  return {
    allowed: true,
    domain: "none",
    action: "allow",
    reasonCode: null,
    refusalMessage: null,
    disclaimer: null,
  };
}

/** Creates an immutable, PII-scrubbed Decision-Trace record for an AI call (SAAS-156). */
export function createDecisionTrace(input: DecisionTraceInput): DecisionTraceRecord {
  const scrub = input.scrubber ?? defaultScrub;
  const scrubbedTools: TraceToolCall[] = (input.toolCalls ?? []).map((call) => {
    const rawJson = JSON.stringify(call.args ?? {});
    const scrubbed = scrub(rawJson);
    return Object.freeze({
      toolName: call.toolName,
      sanitizedArgsJson: scrubbed.redactedText,
      piiScrubbed: scrubbed.wasRedacted,
    });
  });

  const record: DecisionTraceRecord = {
    schemaVersion: TRACE_SCHEMA_VERSION,
    traceId: input.traceId && input.traceId.trim() ? input.traceId.trim() : generateTraceId(),
    timestampIso: input.timestampIso ?? new Date().toISOString(),
    tenantId: input.tenantId.trim(),
    modelVersion: input.modelVersion.trim(),
    promptVersion: input.promptVersion.trim(),
    route: input.route.trim(),
    toolCalls: Object.freeze(scrubbedTools),
    latencyMs: Math.max(0, Math.round(Number.isFinite(input.latencyMs) ? input.latencyMs : 0)),
    confidenceScore: clamp(input.confidenceScore, MIN_CONFIDENCE, MAX_CONFIDENCE),
    piiRedacted: Boolean(input.piiRedacted || scrubbedTools.some((t) => t.piiScrubbed)),
    injectionRiskScore: clamp(input.injectionRiskScore, 0, MAX_INJECTION_SCORE),
    boundaryRefusal: input.boundaryRefusal,
    outcome: input.outcome,
  };

  return Object.freeze(record);
}

/** Serializes an immutable DecisionTraceRecord into a single-line JSON audit payload. */
export function serializeDecisionTrace(record: DecisionTraceRecord): string {
  return JSON.stringify(record);
}

/** Builds and emits an immutable decision trace to an optional audit sink. */
export async function recordDecisionTrace(
  input: DecisionTraceInput,
  sink?: DecisionTraceSink,
): Promise<DecisionTraceRecord> {
  const record = createDecisionTrace(input);
  if (sink) {
    await sink(record);
  }
  return record;
}
