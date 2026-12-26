import type { Lang } from "@core/i18n";
import type { careContext } from "../../data/care-context";
import { loadSummaryRules } from "../../data/summary-rules";
import { loadSummary } from "../../data/summary-store";
import { stillTrue } from "../../domain/summary-check";
import { aiReady } from "../../services/ai-ready";
import { dayFacts } from "../../services/day-facts";
import { SummaryMaker } from "./summary-maker";

/** The AI's own summary on Today. Nothing at all while its Admin switch is off, no AI is working, or there is too little to sum up. */
export async function DaySummary({ c, lang, weekDays }: { c: Awaited<ReturnType<typeof careContext>>; lang: Lang; weekDays: number }) {
  const rules = await loadSummaryRules();
  if (!rules || c.failed) return null;
  const facts = dayFacts(c, lang, weekDays, rules.items);
  if (facts.length < rules.minItems) return null;
  const [saved, ready] = await Promise.all([loadSummary(), aiReady()]);
  const mine = saved?.day === c.today && saved.lang === lang ? saved : null;
  const lines = stillTrue(mine?.lines ?? [], new Set(facts.map((f) => f.id)));
  const left = ready && (saved?.day !== c.today || saved.tries < rules.perDay);
  if (!lines.length && !left) return null;
  return <SummaryMaker key={`${c.today}:${lines.map((l) => l.text).join()}`} saved={lines} canAgain={left} />;
}
