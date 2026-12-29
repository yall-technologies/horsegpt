import Link from "next/link";
import { Bar } from "@/components/riding/dialog";
import { Badge, ButtonLink, Icon } from "@core/ui";
import { feedBoard, lowStock } from "@/lib/data/barn";
import { roundOverview } from "../data/round-overview";
import { MissedAlert } from "@/components/barn/rounds-summary";
import { todayOn } from "../data/today-on";

// Today: the day's rounds, feeding and low stock, linked to the barn care screens. Fails alone; says nothing if not switched on.
export async function BarnToday({ today }: { today: string }) {
  if (!(await todayOn())) return null;
  const [ov, board, low] = await Promise.all([roundOverview(today), feedBoard(today), lowStock()]);
  const prog = { state: ov.state, rows: ov.today };
  if (prog.state === "missing" && board.state === "missing") return null;
  const fed = board.rows.filter((r) => r.ticked).length;
  return (
    <section aria-label="Barn rounds" className="mb-6 grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[18px]"><Link href="/barn" className="text-ink no-underline hover:underline">Barn rounds</Link></h2>
        {low.rows.length > 0 && <Link href="/barn/stock" className="no-underline"><Badge tone="warn"><Icon name="alert" size={14} />{low.rows.length} running low</Badge></Link>}
      </div>
      <MissedAlert missed={ov.missed} />
      {prog.rows.length === 0 && board.rows.length === 0 ? (
        <>
          <p className="text-muted">Make a daily checklist for your rounds and tick it off here, one tap at a time.</p>
          <ButtonLink href="/barn/checklists" size="sm" icon="plus" className="justify-self-start">Make a checklist</ButtonLink>
        </>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {prog.rows.map((p) => (
            <div key={p.id} className="grid gap-1">
              <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-semibold long-text">{p.name}</span><span className="num text-[15px] text-muted">{p.done} of {p.total} done</span></p>
              <Bar pct={p.total ? (p.done / p.total) * 100 : 0} label={`${p.name}: ${p.done} of ${p.total}`} tone={p.total > 0 && p.done === p.total ? "ok" : "teal"} />
            </div>
          ))}
          {board.rows.length > 0 && (
            <div className="grid gap-1">
              <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-semibold">Feeding</span><span className="num text-[15px] text-muted">{fed} of {board.rows.length} fed</span></p>
              <Bar pct={(fed / board.rows.length) * 100} label={`Fed: ${fed} of ${board.rows.length}`} tone={fed === board.rows.length ? "ok" : "teal"} />
            </div>
          )}
        </div>
      )}
      <p className="flex flex-wrap gap-x-4 text-[15px]"><Link href="/barn/checklists">Checklists</Link><Link href="/barn/feed">Feed board</Link><Link href="/barn">All barn care</Link></p>
    </section>
  );
}
