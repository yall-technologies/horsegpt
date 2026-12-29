/** One question to the AI. `most` is the longest reply allowed. */
export type Ask = { system: string; prompt: string; most: number };
export type Say = (ask: Ask) => Promise<string>;
/** The instruction for picking, from Admin's prompts. It may use {{question}} and {{none}}. */
export type GuidedWords = { pick: string };
/** The instruction for copying. It may use {{what}} and {{none}}; `none` is what the AI answers when there is nothing to copy. */
export type CopyWords = { copy: string; none: string };
