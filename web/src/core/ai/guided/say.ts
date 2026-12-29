/** One question to the AI. `most` is the longest reply allowed. */
export type Ask = { system: string; prompt: string; most: number };
export type Say = (ask: Ask) => Promise<string>;
/** Instruction texts from Admin's prompts. `pick` may use {{question}} and {{none}}; `copy` may use {{what}} and {{none}}.
 *  `none` is the word the AI answers when there is nothing to copy. */
export type GuidedWords = { pick: string; copy: string; none: string };
