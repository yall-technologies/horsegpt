import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { myClaimsAndCorrections, myMoney } from "../data/statbook-read";
import { myResultsByHorse } from "../data/member-results";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { day, usd } from "../components/format";
import { seasonMoney } from "../domain/season-money";

export const mySeasonMetadata: Metadata = { title: "My season" };
const BACK = "/results/me";
const WHO = [["public", "Everyone"], ["members", "Members"], ["owner", "Only me"]] as const;

// W18, W25, W41: winnings against fees (fees are Only me unless shared), season goals, how a rider's name shows,
// and the claims and corrections the member sent.
export async function MySeasonPage() {
  const [rules, money, mine, sent] = await Promise.all([resultsRules(), myMoney(), myResultsByHorse(), myClaimsAndCorrections()]);
  const runs = mine.ok ? mine.data.flatMap((h) => h.rows) : [];
  const s = seasonMoney(runs.map((r) => ({ date: r.date ?? "", cents: Math.round((r.money ?? 0) * 100) })), money.runFees.rows, money.fees.rows);
  return (
    <Frame title="My season" tab="money" sub="What you won, what you paid, and your goals. Fees are yours alone unless you share them.">
      <Block title="Won and paid">
        <p className="text-[17px] num">Won {usd(s.wonCents / 100)} · Paid {usd(s.paidCents / 100)} · <strong>Net {usd((s.wonCents - s.paidCents) / 100)}</strong></p>
        <Act act="fee_add" back={BACK} submit="Add a fee" variant="primary">
            <div className="grid gap-2 md:grid-cols-3">
              <label className="field">Event<input name="event_name" required className="input" /></label>
              <label className="field">Paid on<input name="paid_on" type="date" required className="input" /></label>
              <label className="field">Amount (USD)<input name="amount" inputMode="decimal" required className="input" /></label>
            </div>
        </Act>
        <ul className="divide-y divide-line">{money.fees.rows.map((f) => (
          <Line key={f.id}><span className="flex-1">{day(f.paid_on)} · {f.event_name}</span><span className="num">{usd(f.amount_cents / 100)}</span>
            <span className="text-muted">{WHO.find((w) => w[0] === f.audience)?.[1] ?? f.audience}</span></Line>
        ))}</ul>
      </Block>
      {rules.on("results_goals") ? <Block title="Season goals" n={money.goals.rows.length}>
        {!money.goals.rows.length ? <EmptyState icon="flag" title="No goals yet" body="Set a money, runs or qualifying goal. Money goals start Only me." /> : (
          <ul className="divide-y divide-line">{money.goals.rows.map((g) => <Line key={g.id}><span className="flex-1">{g.season} · {g.label}</span><span className="num">{g.target ?? ""}</span></Line>)}</ul>
        )}
        <Act act="goal_add" back={BACK} submit="Add a goal">
          <div className="grid gap-2 md:grid-cols-4">
            <label className="field">Season<input name="season" inputMode="numeric" required className="input" /></label>
            <label className="field">Kind<select name="kind" className="input">{["money", "checks", "runs", "qualify", "time", "points", "other"].map((k) => <option key={k}>{k}</option>)}</select></label>
            <label className="field">Goal<input name="label" required className="input" /></label>
            <label className="field">Target<input name="target" inputMode="decimal" className="input" /></label>
          </div>
        </Act>
      </Block> : null}
      <Block title="How your name shows on results">
        {!money.riderPages.length ? <p className="text-muted">Make a rider page to choose this.</p> : (
          <ul className="divide-y divide-line">{money.riderPages.map((p) => (
            <Line key={p.id}><span className="flex-1">{p.name}: {p.show_initials ? "initials" : "full name"}</span>
              <Act act="rider_name" back={BACK} values={{ rider: p.id, initials: String(!p.show_initials) }} submit={p.show_initials ? "Show full name" : "Show initials only"} /></Line>
          ))}</ul>
        )}
      </Block>
      <Block title="Claims and corrections you sent" n={sent.claims.rows.length + sent.corrections.rows.length}>
        <ul className="divide-y divide-line">
          {sent.claims.rows.map((c) => <Line key={c.id}><span className="flex-1">These are me: {c.rider_name} ({c.source})</span><span>{c.status}</span></Line>)}
          {sent.corrections.rows.map((c) => <Line key={c.id}><span className="flex-1">Fix: {c.what}</span><span>{c.status}{c.deadline ? ` · ask by ${day(c.deadline)}` : ""}</span></Line>)}
        </ul>
      </Block>
    </Frame>
  );
}
