import { dueWords, shortDate } from "@/lib/care-dates";
import { getLang } from "@core/i18n/server";

/** "In 12 days" or "3 days overdue", in the member's language, and red once it's late. */
export const Due = async ({ on, today }: { on: string; today: string }) => <span className={on < today ? "font-semibold text-error" : undefined}>{dueWords(on, today, await getLang())}</span>;
/** "Dec 27", in the member's language. */
export const Day = async ({ on, today }: { on: string; today: string }) => <span>{shortDate(on, today, await getLang())}</span>;
