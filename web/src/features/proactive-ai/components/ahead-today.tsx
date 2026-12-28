import Link from "next/link";
import { AheadList } from "./ahead-list";
import { readCards } from "../services/read-cards";

const ON_TODAY = 2;

/** The first few cards, for the Today page. Shows nothing when there is nothing to say. */
export async function AheadToday() {
  const { rows } = await readCards();
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="h-ahead" className="mb-6">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 id="h-ahead">Thinking ahead</h2>
        <Link href="/ai/proactive" className="inline-flex min-h-12 items-center">All cards</Link>
      </div>
      <AheadList cards={rows.slice(0, ON_TODAY)} />
    </section>
  );
}
