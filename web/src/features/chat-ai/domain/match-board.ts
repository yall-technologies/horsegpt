import { plainWords } from "../../../core/ai/plain-words.ts";

const FILLER = new Set(["standings", "standing", "leaderboard", "leaders", "world", "season", "the"]);

/** The one standings board the words name, or null when none or more than one fits. Never a guess: a title that says exactly
 *  the words doesn't win over another board they also fit. */
export function matchBoard<T extends { board: string; title: string }>(asked: string, boards: readonly T[]): T | null {
  const words = plainWords(asked).split(" ").filter((w) => w && !FILLER.has(w));
  if (!words.length) return null;
  const byId = boards.find((b) => b.board === asked);
  if (byId) return byId;
  const fits = boards.filter((b) => { const title = plainWords(`${b.title} ${b.board.replace(/_/g, " ")}`); return words.every((w) => title.includes(` ${w}`)); });
  return fits.length === 1 ? fits[0]! : null;
}
