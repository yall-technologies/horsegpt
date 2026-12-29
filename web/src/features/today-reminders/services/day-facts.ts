import "server-only";
import { addDays } from "@/lib/care-dates";
import type { Lang } from "@core/i18n";
import type { careContext } from "../data/care-context";
import { summaryFacts } from "../domain/summary-facts";

/** The dates a summary is about: everything late, today, and the days Today calls "this week". */
export const dayFacts = (c: Awaited<ReturnType<typeof careContext>>, lang: Lang, weekDays: number, max: number) =>
  summaryFacts({ items: c.items, names: c.names, today: c.today, until: addDays(c.today, weekDays), tz: c.tz, lang, max });
