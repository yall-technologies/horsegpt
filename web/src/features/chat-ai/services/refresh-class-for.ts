import "server-only";
import { RefreshClass } from "../domain/research-memory-shared";

// Pure: which kind of question this is, so we know how long a saved answer stays good.
export function refreshClassFor(query: string, now = new Date()): RefreshClass {
  const q = query.toLowerCase();
  if (/\b(news|latest|today|this week|outbreak|recall|update|right now|current(ly)?)\b/.test(q)) return "news";
  if (/\b(standings?|leads?|leader(board)?s?|top 15|qualif)/.test(q)) return "standings";
  if (/\b(rule|rulebook|allowed|withdrawal|penalt|format|division|split)/.test(q)) return "rulebook";
  const years = [...q.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));
  const thisYear = now.getUTCFullYear();
  if (/\b(won|winner|champion|results?|placed|average)\b/.test(q) && years.length && Math.max(...years) < thisYear) return "final_result";
  if (/\b(won|winner|champion)\b/.test(q)) return "standings"; // this season's winners can still change for a few days
  if (/\b(how (do|to)|what is|history|breed|signs|symptoms|feed|teach)\b/.test(q)) return "reference";
  return "other";
}
