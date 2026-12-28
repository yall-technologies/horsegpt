import "server-only";
import { livePrompt } from "@core/ai/prompts";
import { marker, PROMPT_WORDS, type VideoTask } from "../domain/prompts";

/** The AI's instructions for one task, from the database: the shared rules plus the task for a look, one text for a run. */
export async function systemFor(task: VideoTask): Promise<string> {
  if (task === "notes" || task === "frame") return `${marker(task)}\n${await livePrompt(`video.${task}`)}`;
  const [base, look] = await Promise.all([livePrompt("look.base", PROMPT_WORDS), livePrompt(`look.${task}`, PROMPT_WORDS)]);
  return `${marker(task)}\n${base}\n\n${look}`;
}
