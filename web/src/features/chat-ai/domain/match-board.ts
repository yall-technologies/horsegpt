import { plainWords } from "../../../core/ai/plain-words.ts";

const FILLER = new Set(["standings", "standing", "leaderboard", "leaders", "world", "season", "the"]);

/** The one standings board the words name, or null when none or more than one fits. Never a guess. */
export function matchBoard<T extends { board: string; title: string }>(asked: string, boards: readonly T[]): T | null {
  const words = plainWords(asked).split(" ").filter((w) => w && !FILLER.has(w));
  if (!words.length) return null;
  const exact = boards.filter((b) => b.board === asked || plainWords(b.title) === plainWords(asked));
  if (exact.length) return exact.length === 1 ? exact[0]! : null;
  const fits = boards.filter((b) => { const title = plainWords(`${b.title} ${b.board.replace(/_/g, " ")}`); return words.every((w) => title.includes(` ${w}`)); });
  return fits.length === 1 ? fits[0]! : null;
}
