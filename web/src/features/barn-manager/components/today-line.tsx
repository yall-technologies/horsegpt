import Link from "next/link";
import { barnToday } from "../data/today";
import { count } from "../domain/say";

const LINK = "inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 font-semibold text-ink no-underline hover:bg-soft hover:text-ink";
/** What is still open at the barn today, each part a link to where it gets done. */
export async function TodayLine({ barn, today }: { barn: string; today: string }) {
  const { lists, feedingsLeft, low } = await barnToday(barn, today);
  const open = lists.filter((l) => l.done < l.total).length;
  const parts = [
    { href: "/barn/checklists", text: open ? `${count(open, "checklist")} to finish` : "", id: "lists" },
    { href: "/barn/feed", text: feedingsLeft ? `${count(feedingsLeft, "feeding")} left` : "", id: "feed" },
    { href: "/barn/stock", text: low ? `${low} running low` : "", id: "low" },
  ].filter((p) => p.text);
  if (!parts.length) return null;
  return <ul aria-label="Still open today" className="flex flex-wrap gap-2">{parts.map((p) => <li key={p.id}><Link href={p.href} className={LINK}>{p.text}</Link></li>)}</ul>;
}
