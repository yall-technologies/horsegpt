import Link from "next/link";
import { shortDate } from "@/lib/care-dates";
import type { Watch } from "../services/load-watches";

/** Other people's mares whose watch I'm on. */
export function WatchHelping({ watches, today }: { watches: Watch[]; today: string }) {
  const helping = watches.filter((w) => w.level === 1);
  return (
    <section aria-labelledby="help-h" className="grid gap-3">
      <h2 id="help-h">Mares I&apos;m watching for others</h2>
      {helping.length === 0 ? <p className="text-muted">None right now. When someone adds you to their mare&apos;s watch, she shows here.</p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {helping.map((w) => (
            <li key={w.breeding_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
              <div className="min-w-0">
                <p className="font-semibold long-text">{w.mare_name ?? "A mare"}</p>
                <p className="text-[15px] text-muted num">{w.due_on ? `Due ${shortDate(w.due_on, today)}` : "No due date yet"}</p>
              </div>
              <Link href={`/breeding/watch/${w.breeding_id}`} className="inline-flex min-h-12 items-center font-semibold">Team and alarm</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
