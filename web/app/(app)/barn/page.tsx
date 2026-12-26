import type { Metadata } from "next";
import Link from "next/link";
import { QuickLogBox } from "@/components/quick-log/quick-log-box";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { BlanketPanel } from "@/components/barn/blanket-panel";
import { TzCookie } from "@/components/care/tz-cookie";
import { Bar } from "@/components/riding/dialog";
import { Badge, ButtonLink, Icon, PageHeader } from "@core/ui";
import { dayTitle, todayIn } from "@/lib/care-dates";
import { feedBoard, lowStock } from "@/lib/data/barn";
import { barnScope } from "@/lib/data/barn-scope";
import { roundOverview } from "@/lib/data/barn-deep";
import { MissedAlert, WeeklyCard } from "@/components/barn/rounds-summary";
import { workBarn } from "@/lib/data/work-barn";
import { BarnChoice } from "@features/barn-manager/server";
import { OfflineNotes } from "@features/barnboss/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Barn care" };

const card = "grid content-start gap-2 rounded-[16px] border border-line bg-card p-4";

export default async function BarnPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const scope = await barnScope();
  const [barn, ov, board, low] = await Promise.all([workBarn(), roundOverview(today, scope), feedBoard(today, scope), lowStock(scope)]);
  const prog = { state: ov.state, rows: ov.today };
  const fed = board.rows.filter((r) => r.ticked).length;
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title={barn ? `${barn.name}: barn care` : "Barn care"} sub={`${dayTitle(today)}. Rounds, feeding, stalls, stock and tack.`} />
      <BarnTabs current="home" />
      <BarnChoice />
      <div className="mb-4 max-w-2xl"><QuickLogBox /></div>
      <div className="mb-4 grid gap-4"><MissedAlert missed={ov.missed} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Daily checklists" className={card}>
          <h2 className="text-[18px]"><Link href="/barn/checklists" className="text-ink no-underline hover:underline">Daily checklists</Link></h2>
          {prog.state === "missing" ? <p className="text-muted">Not switched on yet.</p> : prog.rows.length === 0 ? (
            <><p className="text-muted">No checklists for today. Make one for your morning and evening rounds.</p><ButtonLink href="/barn/checklists" size="sm" icon="plus" className="justify-self-start">Make a checklist</ButtonLink></>
          ) : (
            <>
              <ul className="grid gap-3">{prog.rows.map((p) => (
                <li key={p.id} className="grid gap-1"><p className="flex flex-wrap items-baseline gap-x-2"><span className="font-semibold long-text">{p.name}</span><span className="num text-[15px] text-muted">{p.done} of {p.total} done</span>{p.total > 0 && p.done === p.total && <Badge tone="ok">Done</Badge>}</p>
                  <Bar pct={p.total ? (p.done / p.total) * 100 : 0} label={`${p.name}: ${p.done} of ${p.total}`} tone={p.total > 0 && p.done === p.total ? "ok" : "teal"} /></li>
              ))}</ul>
              <Link href="/barn/checklists" className="text-[15px]">Open the checklists</Link>
            </>
          )}
        </section>
        <section aria-label="Feed board" className={card}>
          <h2 className="text-[18px]"><Link href="/barn/feed" className="text-ink no-underline hover:underline">Feed board</Link></h2>
          {board.state === "missing" ? <p className="text-muted">Not switched on yet.</p> : board.rows.length === 0 ? (
            <><p className="text-muted">No feed plans yet. Set up what each horse gets, and the whole barn shows here to tick off.</p><ButtonLink href="/barn/feed?view=plans" size="sm" icon="plus" className="justify-self-start">Set up feed plans</ButtonLink></>
          ) : (
            <><p className="num text-[22px] font-bold">{fed} of {board.rows.length}<span className="ml-1 text-[15px] font-normal text-muted">feedings done today</span></p>
              <Bar pct={(fed / board.rows.length) * 100} label={`Fed: ${fed} of ${board.rows.length}`} tone={fed === board.rows.length ? "ok" : "teal"} />
              <Link href="/barn/feed" className="text-[15px]">Open the feed board</Link></>
          )}
        </section>
        <section aria-label="Stock" className={card}>
          <h2 className="text-[18px]"><Link href="/barn/stock" className="text-ink no-underline hover:underline">Feed and supply stock</Link></h2>
          {low.state === "missing" ? <p className="text-muted">Not switched on yet.</p> : low.rows.length === 0 ? <p className="text-muted">Nothing is running low.</p> : (
            <><p className="flex items-center gap-2 font-semibold"><Icon name="alert" className="text-gold-ink" />{low.rows.length} running low</p>
              <ul className="list-disc pl-6 text-[15px]">{low.rows.slice(0, 4).map((s) => <li key={s.id} className="long-text">{s.name}</li>)}</ul></>
          )}
          <Link href="/barn/stock" className="text-[15px]">Open stock</Link>
        </section>
        <section aria-label="More barn tools" className={card}>
          <h2 className="text-[18px]">More</h2>
          <ul className="grid gap-1 text-[16px]">
            <li><Link href="/barn/tools">All barn tools</Link></li>
            <li><Link href="/barn/whiteboard">Whiteboard: who is on and what is left</Link></li>
            <li><Link href="/barn/repairs">Repairs</Link></li>
            <li><Link href="/barn/places">Stalls, pastures and horse moves</Link></li>
            <li><Link href="/barn/tack">Tack and fit notes</Link></li>
            <li><Link href="/barn/billing">Billing: monthly invoices and online payments</Link></li>
            <li><Link href="/tools/ration">Feed ration calculator</Link></li>
            <li><Link href="/weather">Weather at the barn</Link></li>
          </ul>
        </section>
      </div>
      {ov.lists.length > 0 && <div className="mt-4 max-w-3xl"><WeeklyCard weekly={ov.weekly} /></div>}
      <div className="mt-4 max-w-3xl"><OfflineNotes /></div>
      <div className="mt-4 max-w-3xl"><BlanketPanel scope={scope} /></div>
    </>
  );
}
