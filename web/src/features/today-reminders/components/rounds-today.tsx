import Link from "next/link";
import { ButtonLink } from "@core/ui";
import { feedBoard, lowStock } from "@/lib/data/barn";
import { roundOverview } from "../data/round-overview";
import { runsOn } from "@/lib/rounds";
import { MissedAlert } from "@/components/barn/rounds-summary";

// Today: the day's rounds with one tap per chore and a "Fed all" button. Says nothing when barn care isn't switched on.
export async function RoundsToday({ today }: { today: string }) {
  const [ov, board, low] = await Promise.all([roundOverview(today), feedBoard(today), lowStock()]);
  if (ov.state === "missing" && board.state === "missing") return null;
  const ticked = new Set(ov.ticks.filter((t) => t.onDate === today).map((t) => `${t.checklistId}:${t.itemKey}`));
  const lists = ov.lists.filter((l) => runsOn(l, today)).map((l) => ({ id: l.id, name: l.name, items: l.items.map((i) => ({ key: i.key, label: i.label, perHorse: !!i.perHorse, done: ticked.has(`${l.id}:${i.key}`) })) })).filter((l) => l.items.length);
  if (!lists.length && !board.rows.length) {
    return (
      <section aria-label="Today's rounds" className="mb-6 grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <h2 className="text-[18px]"><Link href="/barn" className="text-ink no-underline hover:underline">Today&apos;s rounds</Link></h2>
        <p className="text-muted">Make a daily checklist for your rounds and tick it off here, one tap per chore.</p>
        <ButtonLink href="/barn/checklists" size="sm" icon="plus" className="justify-self-start">Make a checklist</ButtonLink>
      </section>
    );
  }
  return (
    <>
      <MissedAlert missed={ov.missed} />
      <section aria-label="Today's rounds" className="mb-6 grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <h2 className="text-[18px]"><Link href="/barn/checklists" className="text-ink no-underline hover:underline">Today&apos;s rounds</Link></h2>
        <ul className="grid gap-2">
          {lists.map((l) => <li key={l.id} className="long-text"><Link href="/barn/checklists">{l.name}</Link> · {l.items.filter((i) => i.done).length} of {l.items.length} done</li>)}
        </ul>
        {board.rows.length > 0 && <p><Link href="/barn/feed">Feeding: {board.rows.filter((r) => r.ticked).length} of {board.rows.length} fed</Link></p>}
        {low.rows.length > 0 && <p><Link href="/barn/stock">{low.rows.length} running low</Link></p>}
        <ButtonLink href="/barn/checklists" size="sm" className="justify-self-start">Tick today&apos;s rounds</ButtonLink>
      </section>
    </>
  );
}
