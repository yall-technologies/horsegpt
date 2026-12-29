import "server-only";
import { findFacts } from "./find-facts";

const FACTS_MAX = 30;
/** Saved facts for the question, read before the AI is asked. saved-note.ts words them. null = they couldn't be read. */
export const savedResearchFor = (question: string) => findFacts(question, FACTS_MAX);
