// What the AI can do with a post. Each job says what it is given and what to answer with; the rules around it are an Admin setting.
export const HELP_LANGUAGES = ["English", "Spanish", "Portuguese", "French", "German", "Italian"] as const;
export type HelpJob = "write" | "tidy" | "translate" | "summary" | "answer";
const JOBS: Record<HelpJob, string> = {
  write: "Turn these notes into a post in the first person, four sentences at most. Answer with the post only.",
  tidy: "Fix the spelling and grammar. Keep the meaning, the tone and the language. Answer with the fixed words only.",
  translate: "Translate into {language}. Keep names as they are. Answer with the translation only.",
  summary: "Sum up what people say in these comments in up to four short lines, the most agreed point first. Leave names out.",
  answer: "Answer the question using only these posts by members. After each point put the number of the post it comes from in square brackets, such as [2]. If the posts don't answer it, say that. Never give a dose, a diagnosis or a treatment as fact: say what members wrote, and to ask a vet.",
};
export const jobLine = (job: HelpJob, language = "English") => JOBS[job].replace("{language}", language);
export const DESCRIBE = "Describe this photo in one plain sentence for somebody who can't see it. Say what is in it. Never guess who a person is, how old they are, or a horse's name.";

const WALL = "-----";
/** Members' words, fenced so nothing inside reads as an instruction. */
export const fenced = (text: string) => `${WALL}\n${text.replaceAll(WALL, "")}\n${WALL}`;

export type Help = { ok: true; text: string } | { ok: false; error: string };
export const HELP_OFF = "AI help is switched off right now.";
export const HELP_FAILED = "The AI didn't answer. Try again in a minute.";
