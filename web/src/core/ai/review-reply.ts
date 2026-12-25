// Reads what the AI wrote when it checked its own answer: a worklist, a line of ===, then OK or the corrected answer.
const DIVIDER = /^\s*={3,}\s*$/m;
const HOLDS = /^\W*ok\b\W*$/i;
const NO_SOURCE = /\|\s*\W*not found\W*$/i;
const SHORTEST_REWRITE = 0.4; // a "rewrite" shorter than this share of the answer is a remark about it, not an answer

export type Review = {
  /** The corrected answer, or null when the first one stays. */
  better: string | null;
  /** How many statements the AI copied a source for, and how many it found none for. */
  quoted: number; notFound: number;
};

export function reviewReply(reply: string, answer: string): Review {
  const parts = reply.split(DIVIDER);
  const list = parts.length > 1 ? parts[0]!.split("\n").filter((line) => line.includes("|")) : [];
  const verdict = parts.slice(parts.length > 1 ? 1 : 0).join("\n").trim();
  const isAnswer = !HOLDS.test(verdict) && verdict.length >= answer.length * SHORTEST_REWRITE;
  // A worklist that never got to its verdict is not an answer.
  const stray = parts.length === 1 && verdict.split("\n").some((line) => NO_SOURCE.test(line));
  const notFound = list.filter((line) => NO_SOURCE.test(line)).length;
  return { better: isAnswer && !stray ? verdict : null, quoted: list.length - notFound, notFound };
}
