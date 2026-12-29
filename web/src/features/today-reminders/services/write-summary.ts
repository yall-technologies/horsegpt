import "server-only";
import { extractJson, scrubPii, tagUntrustedData, UNTRUSTED_DATA_POLICY_HEADER } from "@core/ai";
import { db } from "@core/data/db";
import { getLang } from "@core/i18n/server";
import { careContext } from "../data/care-context";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { summaryPrompt } from "../data/summary-prompt";
import { loadSummaryRules } from "../data/summary-rules";
import { finishSummary, startSummary } from "../data/summary-store";
import { checkSummary, type SummaryLine } from "../domain/summary-check";
import { factList } from "../domain/summary-facts";
import { aiReady } from "./ai-ready";
import { dayFacts } from "./day-facts";

const LANGUAGE = { en: "English", es: "Spanish" } as const;

/** Has the AI write today's summary from the member's own dates, keeps what checks out, and saves it. null: nothing to show. */
export async function writeSummary(): Promise<SummaryLine[] | null> {
  const [{ userId }, on] = await Promise.all([db(), loadSummaryRules()]);
  if (!userId || !on || !(await aiReady())) return null;
  const [lang, rules] = await Promise.all([getLang(), loadDaysheetRules()]);
  const [c, system] = await Promise.all([careContext({ days: rules.todayHorizonDays }), summaryPrompt({ lines: String(on.lines), language: LANGUAGE[lang] })]);
  const facts = dayFacts(c, lang, rules.dueWeekDays, on.items);
  if (!system || c.failed || facts.length < on.minItems || !(await startSummary(userId, c.today, lang))) return null;
  let lines: SummaryLine[] | null = null;
  try {
    const horses = [...c.names.values()];
    const { output } = await extractJson({
      job: "facts", system: `${system}\n\n${UNTRUSTED_DATA_POLICY_HEADER}`, prompt: tagUntrustedData(scrubPii(factList(facts)).text, "member-dates", "document"), usage: { userId },
      parse: (t) => checkSummary(t, facts, { horses, today: c.today, max: on.lines }),
    });
    lines = output as SummaryLine[];
  } catch (e) { console.error("[today] summary:", e instanceof Error ? e.message : e); }
  await finishSummary(userId, c.today, lines);
  return lines;
}
