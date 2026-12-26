import "server-only";
import { z } from "zod";
import { readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { formForPrompt, type FormLine, type FormReading } from "../domain/form-lines";
import { FIELD } from "../config/limits";
import { paperContent, type Paper } from "./paper-content";

/** The marker line the test stand-in model looks for (scripts/mock-services.mjs). */
export const FORM_TASK = "[HorseGPT vision task: paper form]";
const Reading = z.object({
  lines: z.array(z.object({
    field: z.string().max(FIELD.line), value: z.string().max(FIELD.longText),
    confidence: z.number().min(0).max(1).nullable().catch(null), quote: z.string().max(FIELD.note).catch(""),
  })).catch([]),
});

/** Reads one paper with the list of lines its kind has. Null when the AI can't be given its picture or its words. */
export async function askForm(paper: Paper, kind: string, form: FormLine[], userId?: string): Promise<FormReading[] | null> {
  const content = await paperContent(paper, "Read this paper.");
  if (!content) return null;
  const { output } = await readStructured({
    system: await livePrompt("uploads.form", { task: FORM_TASK, kind, fields: formForPrompt(form) }), schema: Reading, ...(userId ? { usage: { userId } } : {}),
    messages: [{ role: "user", content }],
  });
  return output.lines;
}
