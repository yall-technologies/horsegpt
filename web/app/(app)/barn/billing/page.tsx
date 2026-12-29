import type { Metadata } from "next";
import Link from "next/link";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { EndPlan, InvoiceActions, PlanForm, RunBillingForm } from "@/components/billing/owner-forms";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { barnTeam, myBarns } from "@/lib/data/barn-team";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { barnHorses, listBarnInvoices, listBoardPlans, listUnbilledExpenses } from "@/lib/data/invoices";
import { balanceCents, dueWords, money, shownStatus, STATUS_WORDS } from "@/lib/invoices";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";

export const metadata: Metadata = { title: "Barn billing" };

const TONE = { draft: "neutral", sent: "teal", overdue: "danger", paid: "ok", void: "neutral" } as const;

// Monthly invoices for a barn: board plans plus billable expenses become drafts, you send them, clients pay online or you mark them paid.
export default async function BarnBilling() {
  const [tz, cardPay] = await Promise.all([getTz(), readLiveFlag("money_card_pay")]);
  const today = todayIn(tz);
  const mine = await myBarns();
  const barns = mine.rows.filter((b) => b.can_see_money);
  const barn = barns[0];
  const months = [0, 1, 2].map((n) => { const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - n); const v = `${d.toISOString().slice(0, 7)}-01`; return { value: v, label: monthTitle(v) }; });
  const [inv, plans, unbilled, team, horses] = barn
    ? await Promise.all([listBarnInvoices(barn.barn_id), listBoardPlans(barn.barn_id), listUnbilledExpenses(barn.barn_id), barnTeam(barn.barn_id), barnHorses(barn.barn_id)])
    : [null, null, null, null, []];
  const people = new Map((team?.rows ?? []).map((m) => [m.user_id, m.display_name]));
  // Clients without an account are on the barn's own list.
  const outside = barn ? await loadRows<{ id: string; name: string }>((await db()).sb.from("money_clients").select("id,name").eq("barn_id", barn.barn_id)) : null;
  for (const c of outside?.rows ?? []) people.set(c.id, c.name);
  const clients = (team?.rows ?? []).filter((m) => m.role === "client").map((m) => ({ id: m.user_id, name: m.display_name }));
  const horseName = new Map(horses.map((h) => [h.id, h.name]));
  const openCents = (inv?.rows ?? []).filter((i) => i.kind === "invoice" && (i.status === "sent" || i.status === "overdue")).reduce((n, i) => n + balanceCents(i), 0);
  const unbilledCents = (unbilled?.rows ?? []).reduce((n, e) => n + e.cents, 0);
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Barn billing" sub="Make the monthly invoices from board plans and billable expenses, send them, and mark them paid." />
      <BarnTabs current="billing" />
      <Card tone="cream" className="mb-6">
        {!cardPay ? <>
          <p className="font-semibold">Card payments are switched off.</p>
          <p className="text-[15px]">Clients pay you the way they usually do. When the money is in your hand, use &quot;Mark paid (cash or check)&quot;.</p>
        </> : <><p className="font-semibold">Online payments are in test mode.</p>
        <p className="text-[15px]">Card payments run through HorseGPT&apos;s own Stripe test account, so no real money moves and nothing reaches your bank yet. Paying barn owners directly needs Stripe Connect, which isn&apos;t built. Until then, use &quot;Mark paid (cash or check)&quot; for money you actually receive.</p></>}
      </Card>
      {mine.state === "missing" ? <NotSwitchedOn what="Billing" /> : mine.state === "error" ? <ErrorState title="Your barns didn't load." body="It may be a weak signal. Reload the page to try again." /> : !barn ? (
        <EmptyState icon="farm" title="No barn with billing yet" body={<>Billing is for the owner of a farm or business page, or a manager with money access. Set one up on your <Link href="/profiles">profiles page</Link>.</>} />
      ) : (
        <div className="grid gap-8">
          <section aria-labelledby="b-sum" className="grid gap-4 sm:grid-cols-3">
            <h2 id="b-sum" className="sr-only">{barn.name} at a glance</h2>
            <Card><p className="text-muted">Waiting to be paid</p><p className="num text-[28px] font-semibold" data-testid="open-total">{money(openCents)}</p></Card>
            <Card><p className="text-muted">Billable expenses not on an invoice</p><p className="num text-[28px] font-semibold">{money(unbilledCents)}</p><p className="text-[14.5px] text-muted">{unbilled?.rows.length ?? 0} expense{unbilled?.rows.length === 1 ? "" : "s"}</p></Card>
            <Card><p className="text-muted">Board plans running</p><p className="num text-[28px] font-semibold">{(plans?.rows ?? []).filter((p) => !p.endsOn || p.endsOn >= today).length}</p></Card>
          </section>

          <section aria-labelledby="b-run" className="grid gap-4 lg:grid-cols-2">
            <Card><h2 id="b-run" className="mb-1 text-[19px]">Make this month&apos;s invoices</h2>
              <p className="mb-3 text-[15px] text-muted">One draft per client with their board plans and billable expenses for the month. Nothing goes out until you send it.</p>
              <RunBillingForm barn={barn.barn_id} months={months} /></Card>
            <Card><h2 className="mb-1 text-[19px]">Board plans</h2>
              {(plans?.rows ?? []).length === 0 ? <p className="mb-3 text-muted">No board plans yet.</p> : (
                <ul className="mb-4 grid gap-2">
                  {plans!.rows.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line px-3 py-2">
                      <span className="long-text min-w-0 flex-1"><span className="font-semibold">{horseName.get(p.animalId) ?? "A horse"}</span> for {people.get(p.clientUserId) ?? "a client"}<span className="block text-[14.5px] text-muted">{p.description}{p.endsOn ? `, ended ${longDate(p.endsOn)}` : ""}</span></span>
                      <span className="num font-semibold">{money(p.monthlyCents)} a month</span>
                      {(!p.endsOn || p.endsOn >= today) && <EndPlan plan={p.id} label={`${horseName.get(p.animalId) ?? "horse"} ${p.description}`} />}
                    </li>
                  ))}
                </ul>
              )}
              <PlanForm barn={barn.barn_id} clients={clients} horses={horses} today={today} /></Card>
          </section>

          <section aria-labelledby="b-inv">
            <h2 id="b-inv" className="mb-2">Invoices</h2>
            {inv!.state === "error" ? <ErrorState title="Invoices didn't load." body="It may be a weak signal. Reload the page to try again." /> : inv!.rows.length === 0 ? (
              <p className="text-muted">No invoices yet. Make this month&apos;s invoices above.</p>
            ) : (
              <ul className="grid gap-3">
                {inv!.rows.map((i) => {
                  const st = shownStatus(i.status, i.dueOn, today);
                  const who = people.get(i.clientUserId ?? i.clientId ?? "") ?? "Client";
                  const label = `${i.number ?? "Draft"} for ${who}`;
                  const estimate = i.kind === "estimate";
                  const open = i.status === "sent" || i.status === "overdue";
                  return (
                    <li key={i.id} data-testid="invoice" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="long-text min-w-0 flex-1 text-[17px]">{who}<span className="ml-2 text-[15px] font-normal text-muted">{i.number ? `No. ${i.number}` : "Draft"}{i.periodStart ? ` · ${monthTitle(i.periodStart)}` : ""}</span></h3>
                        {estimate && <Badge tone="neutral">Estimate</Badge>}
                        <Badge tone={TONE[st]}>{STATUS_WORDS[st]}</Badge>
                        <span className="num text-[20px] font-semibold">{money(i.totalCents)}</span>
                      </div>
                      {!estimate && <p className="text-[15px] text-muted">{dueWords({ status: st, dueOn: i.dueOn, paidOn: i.paidOn }, today, longDate)}</p>}
                      {open && !estimate && i.paidCents > 0 && <p className="text-[15px]"><span>Part paid. Still owed:</span> <span className="num font-semibold">{money(balanceCents(i))}</span></p>}
                      <details className="text-[15px]"><summary className="cursor-pointer font-semibold">{i.lines.length} line{i.lines.length === 1 ? "" : "s"}</summary>
                        <ul className="mt-2 grid gap-1">{i.lines.map((l) => <li key={l.id} className="flex gap-3"><span className="long-text min-w-0 flex-1">{l.description}</span><span className="num">{money(l.cents)}</span></li>)}</ul></details>
                      <p><Link href={`/money/invoices/${i.id}?book=b-${i.barnId}`} className="inline-flex min-h-12 items-center font-semibold" aria-label={`Open ${label}`}>Open</Link></p>
                      {!(estimate && open) && <InvoiceActions invoice={i.id} status={i.status} label={label} today={today} partPaid={i.paidCents > 0} outside={!i.clientUserId} />}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
