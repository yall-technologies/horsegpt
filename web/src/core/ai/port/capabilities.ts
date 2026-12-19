// What a model can do, declared per model and checked with Zod at the boundary (admin rows, BYOK forms).
import { z } from "zod";

const MAX_CONTEXT_CEILING = 10_000_000; // tokens; outer bound only, real value is per model

export const capabilitiesSchema = z.object({
  supports_tools: z.boolean(),
  supports_vision: z.boolean(),
  supports_json: z.boolean(),
  max_context: z.number().int().positive().max(MAX_CONTEXT_CEILING),
});

export type Capabilities = z.infer<typeof capabilitiesSchema>;
