import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { usd } from "@core/plans/replaces";
import { loadEarnings } from "../services/load-earnings";
import { loadProgram } from "../services/load-program";
import { LEVEL_WORDS, STATE_WORDS, whatWord, type InviteEarning, type InviteProgram } from "../domain/invite-program";
import { shortDate } from "../domain/invite-status";

export const earningsMetadata: Metadata = { title: "Invite earnings" };
const money = (cents: number) => usd(cents, { cents: true });

/** What a member has earned from people they invited, level by level. Nobody below the first level is named, and never who paid. */
export async function EarningsPage() {
  const [program, lines] = await Promise.all([loadProgram(), loadEarnings()]);
  return (
    <div className="mx-auto grid max-w-[880px] gap-8">
      <div><p><Link href="/invite" className="inline-flex min-h-12 items-center">Back to invites</Link></p>
        <PageHeader title="Invite earnings" sub={<>You earn when people you invited pay for a plan or a course. <Link href="/legal/invite-program">How the program works</Link></>} /></div>
      {program ? <><Totals p={program} /><Levels p={program} /></> : <ErrorState title="Your earnings didn't load" body="Reload the page to try again." />}
      {lines.state === "error" ? <ErrorState title="The list didn't load" body="Reload the page to try again." /> : <Lines rows={lines.rows} />}
    </div>
  );
}

function Totals({ p }: { p: InviteProgram }) {
  const cells = [["Waiting", p.waiting_cents], ["Ready", p.ready_cents], ["Paid", p.paid_cents]] as const;
  return (
    <section aria-labelledby="money-h" className="grid gap-3">
      <h2 id="money-h">Your money</h2>
      <dl className="grid grid-cols-3 gap-2">
        {cells.map(([k, v]) => <div key={k} className="rounded-[14px] border border-line bg-card p-3.5"><dt className="text-[14.5px] text-muted">{k}</dt><dd className="text-[22px] font-bold tabular-nums md:text-[26px]">{money(v)}</dd></div>)}
      </dl>
      <p className="text-[15px] text-muted"><span>Each sale is held for a while in case of a refund. Days held:</span> <span className="tabular-nums">{p.hold_days}</span>. <span>Paying out to a bank isn&rsquo;t open yet, so &ldquo;Ready&rdquo; means owed to you.</span></p>
      <p><Link href="/wallet" className="inline-flex min-h-12 items-center font-semibold">See it in your wallet</Link></p>
      {p.to_parent && <p className="notice">What you earn goes to your parent or guardian.</p>}
      {p.test_cents !== 0 && <p className="notice"><span>Practice sales, not real money:</span> <span className="font-semibold tabular-nums">{money(p.test_cents)}</span></p>}
    </section>
  );
}

function Levels({ p }: { p: InviteProgram }) {
  return (
    <section aria-labelledby="levels-h" className="grid gap-3">
      <h2 id="levels-h">People who joined through you</h2>
      <ul className="grid gap-2">
        {p.levels.map((l) => (
          <li key={l.level} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-2">
            <span className="font-semibold">{LEVEL_WORDS[l.level]}</span>
            <span className="flex items-baseline gap-4"><span className="text-[20px] font-bold tabular-nums">{l.people}</span>
              <span className="text-[15px] text-muted"><span className="tabular-nums">{l.share_pct}%</span> <span>of what HorseGPT keeps</span></span></span>
          </li>
        ))}
      </ul>
      <p className="text-[15px] text-muted"><span>Followers on HorseGPT:</span> <span className="tabular-nums">{p.followers}</span></p>
    </section>
  );
}

function Lines({ rows }: { rows: InviteEarning[] }) {
  if (rows.length === 0) return <EmptyState icon="invite" title="No earnings yet" body="When somebody you invited pays for a plan, your part shows here." action={{ label: "Invite someone", href: "/invite" }} />;
  return (
    <section aria-labelledby="lines-h" className="grid gap-3">
      <h2 id="lines-h">Every sale</h2>
      <Card pad={false}><ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="grid min-h-14 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5">
            <span className="font-semibold">{whatWord(r.what)}</span>
            <span className="text-right font-bold tabular-nums">{money(r.amount_cents)}</span>
            <span className="flex flex-wrap gap-x-3 text-[15px] text-muted"><span>{LEVEL_WORDS[r.tier]}</span><span>{shortDate(r.at)}</span></span>
            <span className="flex flex-wrap justify-end gap-2">{r.test_mode && <Badge>Practice</Badge>}<Badge tone={r.state === "taken_back" ? "danger" : r.state === "waiting" ? "warn" : "ok"}>{STATE_WORDS[r.state]}</Badge></span>
          </li>))}
      </ul></Card>
      <ButtonLink href="/invite" icon="invite" className="justify-self-start">Invite someone</ButtonLink>
    </section>
  );
}
