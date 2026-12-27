import { z } from "zod";
import { APP_ICONS, MADE_CATEGORIES } from "../config/looks.ts";
import { MADE_LINKS } from "./made-links.ts";

// The parts a member-made app is put together from. horsegpt.mini_app_blocks_ok holds the same shape rules in the database, which has the last word.
const LABEL = 80, TEXT = 2000, LINE = 120, LINES = 60, HINT = 160, NAME = 40, TAGLINE = 60, DESCRIPTION = 600, KEY = 35;
const label = z.string().trim().min(1).max(LABEL);
const key = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);
const lines = z.array(z.string().trim().min(1).max(LINE)).min(1).max(LINES);

export const FIELD_KINDS = ["text", "long_text", "number", "money", "date", "yes_no", "choice", "horse"] as const;
export const TOTAL_WAYS = ["sum", "average", "latest", "count"] as const;

export const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("words"), text: z.string().trim().min(1).max(TEXT) }),
  z.object({ type: z.literal("field"), key, label, kind: z.enum(FIELD_KINDS), required: z.boolean().optional(), hint: z.string().max(HINT).optional(), unit: z.string().max(NAME).optional(), options: lines.optional() }),
  z.object({ type: z.literal("checklist"), key, label, items: lines }),
  z.object({ type: z.literal("total"), label, how: z.enum(TOTAL_WAYS), field: key.optional() }),
  z.object({ type: z.literal("link"), label, to: z.string().refine((to) => MADE_LINKS.some((l) => l.href === to)) }),
  z.object({ type: z.literal("history") }),
]);
export const blocksSchema = z.array(blockSchema).min(1);
export const headSchema = z.object({
  name: z.string().trim().min(2).max(NAME), tagline: z.string().trim().min(2).max(TAGLINE), description: z.string().trim().min(2).max(DESCRIPTION),
  category: z.enum(MADE_CATEGORIES as unknown as [string, ...string[]]), icon: z.enum(APP_ICONS as unknown as [string, ...string[]]), tone: z.enum(["teal", "gold", "cream", "ink"]),
  can_copy: z.boolean().optional(),
});

export type Block = z.infer<typeof blockSchema>;
export type FieldBlock = Extract<Block, { type: "field" }>;
export type MadeHead = z.infer<typeof headSchema>;
export type HorseAnswer = { id: string; name: string };
/** What a member typed: text, a number, yes or no, the ticked lines of a checklist, or a horse. */
export type Answer = string | number | boolean | string[] | HorseAnswer;
export type EntryData = Readonly<Record<string, Answer>>;
export type Entry = { id: string; data: EntryData; created_at: string; updated_at: string };

/** A field key that isn't taken yet, made from its label. */
export function keyFrom(text: string, taken: readonly string[]): string {
  const base = text.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "").slice(0, KEY) || "field";
  for (let n = 1; ; n++) {
    const k = n === 1 ? base : `${base}_${n}`;
    if (!taken.includes(k)) return k;
  }
}
