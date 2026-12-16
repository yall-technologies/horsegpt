"use client";
import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { tickAction } from "@/app/(app)/barn/actions";
import { fedAllAction } from "@/app/(app)/log/actions";
import { Badge, Button, Icon } from "@/components/ui";
import { cx } from "@/components/ui/cx";

export type RoundsList = { id: string; name: string; items: { key: string; label: string; perHorse: boolean; done: boolean }[] };

/** Today's rounds: one tap per chore, and "Fed all" ticks every horse's feeding. */
export function RoundsCard({ lists, fedLeft, fedTotal, lowCount }: { lists: RoundsList[]; fedLeft: number; fedTotal: number; lowCount: number }) {
  const start0 = new Set(lists.flatMap((l) => l.items.filter((i) => i.done).map((i) => `${l.id}:${i.key}`)));
  const [done, mark] = useOptimistic(start0, (cur: Set<string>, c: { key: string; on: boolean }) => { const n = new Set(cur); if (c.on) n.add(c.key); else n.delete(c.key); return n; });
  const [fed, setFed] = useOptimistic(fedLeft, (_: number, n: number) => n);
  const [msg, setMsg] = useState<string | null>(null);
  const [, go] = useTransition();
  const tap = (l: RoundsList, key: string, on: boolean) => go(async () => {
    mark({ key: `${l.id}:${key}`, on });
    const r = await tickAction(l.id, key, on, false);
    setMsg(r.ok ? null : r.message);
  });
  const fedAll = () => go(async () => {
    setFed(0);
    const r = await fedAllAction();
    setMsg(r.message);
  });
  return (
    <section aria-label="Today's rounds" className="mb-6 grid gap-4 rounded-[16px] border border-line bg-card p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[18px]"><Link href="/barn" className="text-ink no-underline hover:underline">Today&apos;s rounds</Link></h2>
        {lowCount > 0 && <Link href="/barn/stock" className="no-underline"><Badge tone="warn"><Icon name="alert" size={14} />{lowCount} running low</Badge></Link>}
      </div>
      {fedTotal > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={fed === 0 ? "secondary" : "primary"} icon="check" onClick={fedAll} disabled={fed === 0} className="max-md:w-full">{fed === 0 ? "Everyone is fed" : "Fed all"}</Button>
          <span className="num text-[15px] text-muted">{fedTotal - fed} of {fedTotal} feedings ticked</span>
        </div>
      )}
      {lists.map((l) => (
        <div key={l.id} className="grid gap-2">
          <h3 className="text-[16px] font-bold long-text">{l.name}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {l.items.map((i) => {
              const on = done.has(`${l.id}:${i.key}`);
              return (
                <li key={i.key}>
                  {i.perHorse ? (
                    <Link href="/barn/checklists" className="flex min-h-14 items-center gap-3 rounded-[12px] border-[1.5px] border-line px-4 text-ink no-underline"><span className="flex-1 long-text">{i.label}</span><span className="text-[14.5px] text-muted">each horse</span></Link>
                  ) : (
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => tap(l, i.key, !on)}
                      className={cx("flex min-h-14 w-full items-center gap-3 rounded-[12px] border-[1.5px] px-4 text-left text-[17px]", on ? "border-teal bg-teal-soft text-ink" : "border-line bg-card")}>
                      <span aria-hidden="true" className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-2", on ? "border-teal bg-teal text-white" : "border-line")}>{on && <Icon name="check" size={18} />}</span>
                      <span className="long-text">{i.label}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {msg && <p role="status" className="text-[15px] text-muted">{msg}</p>}
      <p className="flex flex-wrap gap-x-4 text-[15px]"><Link href="/barn/checklists">Checklists</Link><Link href="/barn/feed">Feed board</Link><Link href="/barn">All barn care</Link></p>
    </section>
  );
}
