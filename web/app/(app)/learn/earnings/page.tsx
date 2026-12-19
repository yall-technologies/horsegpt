import Link from "next/link";
import type { Metadata } from "next";
import { getMe } from "@/lib/supabase/server";
import { affiliateSummary, earningsSummary, myCreatorPlan, myEarnings, myPrices } from "@/lib/data/learn";
import { money, monthlyWords, priceChip } from "@features/plans-billing";
import { setCreatorPlan } from "../actions";
import { Badge, Card, PageHeader, buttonClass } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, SectionTitle } from "@/components/learn/parts";

export const metadata: Metadata = { title: "Your earnings" };
export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { course: "Course", video: "Video", membership: "Membership" };
const STATUS: Record<string, string> = { pending: "Waiting out the refund window", available: "Ready to pay out", paid_out: "Paid out" };

export default async function EarningsPage({ searchParams }: { searchParams: Promise<{ plan?: string; plan_problem?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  const back = <BackLink href="/learn" label="Learn" />;
  const [sum, rows, prices, plan, aff] = await Promise.all([earningsSummary(), myEarnings(100), myPrices(), me ? myCreatorPlan(me.userId) : Promise.resolve(null), affiliateSummary()]);
  if (sum.state === "missing") return <div className="mx-auto max-w-[880px]">{back}<NotOnYet what="Earnings" /></div>;
  if (sum.state === "error") return <div className="mx-auto max-w-[880px]">{back}<LoadFailed what="your earnings" href="/learn/earnings" /></div>;
  const s = sum.row;
  const pct = s ? `${(s.fee_bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%` : null;
  const cards: [string, string][] = s ? [
    ["Waiting out the refund window", money(Number(s.pending_cents))],
    ["Ready to pay out", money(Number(s.available_cents))],
    ["Paid out", money(Number(s.paid_out_cents))],
    ["Sales", String(s.sales)],
    ["Members", String(s.members)],
  ] : [];
  return (
    <div className="mx-auto grid max-w-[880px] gap-5">
      <div>{back}
        <PageHeader title="Your earnings" sub="Sell your own courses and videos. You pick the price." />
        {s && s.sales > 0 && s.test_only !== false && <Badge tone="sample">Test sales</Badge>}
      </div>

      {s && (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {cards.map(([l, v]) => (
            <li key={l}><Card className="grid h-full gap-1"><span className="text-[14px] font-semibold text-muted">{l}</span><span className="text-[24px] font-bold">{v}</span></Card></li>
          ))}
        </ul>
      )}
      {s && (
        <Card tone="cream" className="grid gap-1 text-[15.5px]">
          <p>HorseGPT keeps {pct} of each sale.</p>
          <p>Money becomes ready {s.hold_days} days after a sale (the refund window).</p>
          <p>Payouts to your wallet are coming soon.</p>
          {s.payout_route === "parent" && <p>Because you are under 13, your earnings go to your parent&rsquo;s account.</p>}
        </Card>
      )}

      {aff.state === "ok" && aff.row && (
        <section aria-labelledby="invited" className="grid gap-3">
          <SectionTitle><span id="invited">From people you invited</span></SectionTitle>
          <Card className="grid gap-2 text-[15.5px]">
            <p className="text-[24px] font-bold">{money(Number(aff.row.earned_cents))}{aff.row.test_only && aff.row.sales > 0 ? <span className="ml-2 align-middle"><Badge tone="sample">Test sales</Badge></span> : null}</p>
            <p className="text-muted">
              {aff.row.sales} sale{aff.row.sales === 1 ? "" : "s"} · {money(Number(aff.row.pending_cents))} waiting out the refund window · {money(Number(aff.row.available_cents))} ready
            </p>
            <p>
              When someone you invited buys a course, video or membership, {(aff.row.pool_bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}% of HorseGPT&rsquo;s fee is shared with the people who invited them, up to 4 levels: {(aff.row.tier_bps ?? []).map((b) => `${b / 100}%`).join(" / ")}.
            </p>
          </Card>
        </section>
      )}

      <section aria-labelledby="plan" className="grid gap-3">
        <SectionTitle><span id="plan">Your monthly membership</span></SectionTitle>
        <Card className="grid gap-3">
          <p className="text-[15.5px] text-muted">Members pay you every month and get everything you mark &ldquo;Members only&rdquo;. {plan?.active ? `Right now: ${monthlyWords(plan.monthly_cents)}.` : "You haven't turned it on yet."}</p>
          <form action={setCreatorPlan} className="grid gap-3">
            <div className="field">
              <label htmlFor="monthly">Price per month in dollars</label>
              <input id="monthly" name="monthly" inputMode="decimal" className="input" placeholder="5" defaultValue={plan ? String(plan.monthly_cents / 100) : ""} required />
            </div>
            <div className="field">
              <label htmlFor="blurb">What members get (optional)</label>
              <textarea id="blurb" name="blurb" className="input" rows={2} maxLength={300} defaultValue={plan?.blurb ?? ""} />
            </div>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="active" value="1" defaultChecked={plan?.active ?? true} className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" />Taking new members
            </label>
            {sp.plan_problem && <p role="alert" className="error-box">{/HG_PRICE/.test(sp.plan_problem) ? "Pick a monthly price from $1 to $500." : "The price didn't save. Try again."}</p>}
            {sp.plan === "saved" && <p role="status" className="notice">Saved.</p>}
            <button type="submit" className={buttonClass("primary", "md", "justify-self-start")}>Save membership</button>
          </form>
        </Card>
      </section>

      <section aria-labelledby="items" className="grid gap-3">
        <SectionTitle><span id="items">What you sell</span></SectionTitle>
        {prices.rows.length === 0 ? (
          <p className="text-muted">Nothing priced yet. Open one of your courses or videos and use the Price box.</p>
        ) : (
          <ul className="grid gap-2">
            {prices.rows.map((p) => (
              <li key={`${p.item_kind}-${p.item_id}`}>
                <Link href={p.link} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <span className="font-semibold long-text">{p.title}</span>
                  <Badge tone="gold">{priceChip(p.access, p.price_cents)}</Badge>
                  <span className="ml-auto text-[14.5px] text-muted">{KIND[p.item_kind]} · {p.sales} sale{p.sales === 1 ? "" : "s"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ledger" className="grid gap-3">
        <SectionTitle><span id="ledger">Sales and refunds</span></SectionTitle>
        {rows.state === "error" ? <LoadFailed what="your sales" href="/learn/earnings" /> : rows.rows.length === 0 ? (
          <p className="text-muted">No sales yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-[16px] border border-line bg-card">
            <table className="w-full min-w-[640px] text-left text-[15px]">
              <thead><tr className="border-b border-line text-[14px] text-muted">
                <th className="p-3">What</th><th className="p-3">Item</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">HorseGPT</th><th className="p-3 text-right">You get</th><th className="p-3">Status</th>
              </tr></thead>
              <tbody>
                {rows.rows.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-b-0">
                    <td className="p-3">{r.entry_kind === "sale" ? "Sale" : r.entry_kind === "refund" ? "Refund" : "Chargeback"}{r.test_mode ? " (test)" : ""}</td>
                    <td className="p-3 long-text">{r.item_title}</td>
                    <td className="p-3 text-right">{money(r.gross_cents)}</td>
                    <td className="p-3 text-right">{money(r.platform_fee_cents)}</td>
                    <td className="p-3 text-right font-semibold">{money(r.net_cents)}</td>
                    <td className="p-3">{r.entry_kind === "sale" ? STATUS[r.status] : "Taken back"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
