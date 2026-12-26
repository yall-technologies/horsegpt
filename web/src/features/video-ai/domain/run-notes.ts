import { z } from "zod";
// What the AI may answer about one run: coach's notes on the numbers, or an answer about one paused picture.
const LINE = 400, LONG = 800, FEW = 5, TITLE_MAX = 120, WORK_ON_MOST = 3;
export const NotesAnswer = z.object({
  summary: z.string().max(LONG),
  went_well: z.array(z.string().max(LINE)).max(FEW),
  work_on: z.array(z.object({ title: z.string().max(TITLE_MAX), why: z.string().max(LINE), drill: z.string().max(LINE) })).max(WORK_ON_MOST),
  measure_next: z.array(z.string().max(LINE)).max(FEW),
});
export const FrameAnswer = z.object({ answer: z.string().max(LONG), better_picture: z.string().max(LINE).nullable() });
export type NotesAnswer = z.infer<typeof NotesAnswer>;
export type FrameAnswer = z.infer<typeof FrameAnswer>;
export type RunNote = { id: string; at_ms: number | null; question: string | null; created_at: string; model: string | null } & ({ kind: "notes"; answer: NotesAnswer } | { kind: "frame"; answer: FrameAnswer });
