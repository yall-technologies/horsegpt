// Graph AI tool contract. Mini-app manifests name these tools; Zod shapes live here.
import { z } from "zod";

export const graphReadSchema = z.object({
  start_uuid: z.uuid(),
  relation_type: z.string().min(1).max(100).optional(),
});

export const graphNavigateSchema = z.object({
  start_uuid: z.uuid(),
  cursor: z.uuid().optional(),
});

export const graphSafeWriteSchema = z.object({
  from_uuid: z.uuid(),
  to_uuid: z.uuid(),
  relation_type: z.enum(["owned_by", "trained_by", "boarded_at", "leased_by", "ridden_by"]),
});

export const graphHighRiskWriteSchema = z.object({
  old_uuid: z.uuid(),
  canonical_uuid: z.uuid(),
  reason: z.string().min(1).max(100),
});

export const GRAPH_AI_TOOLS = {
  graph_read: { risk: "read", schema: graphReadSchema },
  graph_navigate: { risk: "navigate", schema: graphNavigateSchema },
  graph_safe_write: { risk: "safe_write", schema: graphSafeWriteSchema },
  graph_high_risk_write: { risk: "high_risk_write", schema: graphHighRiskWriteSchema },
} as const;

export type GraphAiToolName = keyof typeof GRAPH_AI_TOOLS;
