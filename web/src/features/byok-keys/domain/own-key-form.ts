// The "use my own AI key" form, checked with Zod at the boundary. Length caps are security bounds (kept in code).
import { z } from "zod";
import { capabilitiesSchema } from "@core/ai/port/capabilities";

export const OWN_KINDS = ["openai-compat", "anthropic", "gemini", "byok-custom"] as const;
export type OwnKind = (typeof OWN_KINDS)[number];
/** Kinds that need the member to give an address. */
export const NEEDS_ADDRESS: readonly OwnKind[] = ["openai-compat", "byok-custom"];

const KEY_MIN = 8;
const KEY_MAX = 500;
const URL_MAX = 300;
const MODEL_MAX = 120;

export const ownKeyForm = z.object({
  kind: z.enum(OWN_KINDS),
  base_url: z.string().trim().max(URL_MAX).optional().default(""),
  model: z.string().trim().min(1).max(MODEL_MAX),
  api_key: z.string().trim().min(KEY_MIN).max(KEY_MAX),
  caps: capabilitiesSchema,
}).refine((f) => !NEEDS_ADDRESS.includes(f.kind) || f.base_url.length > 0, { message: "Add the address", path: ["base_url"] });

export type OwnKeyForm = z.infer<typeof ownKeyForm>;
export type OwnKeyStatus = { hasKey: false } | { hasKey: true; kind: OwnKind; baseUrl: string | null; model: string; last4: string };
