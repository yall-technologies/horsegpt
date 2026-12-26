import "server-only";
import Link from "next/link";
import { getMyPlanRow } from "../services/get-my-plan-row";
import { getPlanRows } from "../services/get-plan-rows";
import { PlanPicker } from "./plan-picker";
import type { PaidInfo } from "./your-plan";
import { getEarnedQuestions } from "../services/get-earned-questions";
import { getReceipts } from "../services/get-receipts";
import { getSeatInvites } from "../services/get-seat-invites";
import { getTrials } from "../services/get-trials";
import { QuestionsToday } from "./questions-today";
import { Receipts } from "./receipts";
import { SeatInvites } from "./seat-invites";
import { ReplacesSection } from "./replaces-section";
import { InviteEarnings } from "./invite-earnings";
import { FreeForEveryone } from "./free-for-everyone";
import { PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { toCatalog, type PlanSlug } from "../domain/plan-catalog";
import { getSwitches } from "@core/switches/get-switches";

const day = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;

export async function PlansPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const [sp, rows, mine, me, sw] = await Promise.all([searchParams, getPlanRows(), getMyPlanRow(), getMe(), getSwitches()]);
  const [earned, trials, bills, offers] = await Promise.all([getEarnedQuestions(), getTrials(), me ? getReceipts(me.userId) : null, getSeatInvites()]);
  const plans = toCatalog(rows);
  const freeCap = plans.find((p) => p.slug === "free")?.dailyCap;
  const current = (plans.find((p) => p.slug === mine?.plan_slug)?.slug ?? "free") as PlanSlug;
  const name = plans.find((p) => p.slug === current)?.name ?? "Free";
  const paid: PaidInfo | null =
    current !== "free" && (mine?.source === "subscription" || mine?.source === "seat")
      ? {
          name,
          source: mine.source,
          interval: mine.billing_interval === "year" ? "year" : mine.billing_interval === "month" ? "month" : null,
          renews: day(mine.current_period_end),
          cancelAtPeriodEnd: mine.cancel_at_period_end === true,
          trialEnds: mine.status === "trialing" ? day(mine.trial_end) : null,
          graceUntil: mine.status === "past_due" ? day(mine.grace_until) : null,
          team: mine.plan_slug === "business",
        }
      : null;
  const checkout = sp.checkout === "done" ? "done" : sp.checkout === "cancelled" ? "cancelled" : null;

  return (
    <div className="mx-auto grid max-w-[1032px] gap-10">
      <div className="grid gap-2">
        <PageHeader title="Plans" sub={<>You&rsquo;re on {name}. Everything in HorseGPT is free; plans only add more AI. Pick monthly or yearly, then a plan. <Link href="/legal/billing">Billing terms</Link></>} />
        {me?.isAdmin && <p role="note" data-testid="admin-no-limit" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">Admin: no limit. Admin accounts skip the daily question limit so you can test. {freeCap ? <>Regular members on Free get {freeCap} a day.</> : null}</p>}
        <SeatInvites invites={offers.rows} />
        <QuestionsToday mine={mine} earned={earned} noLimit={me?.isAdmin === true} />
        <PlanPicker plans={plans} current={current} paid={paid} checkout={checkout} paused={sw.pausePaidSignups} trials={trials} />
        {bills && <Receipts bills={bills} />}
        <p className="mt-2 text-[15px] text-muted">Your own horses, records and files stay yours to open and download on every plan, including Free.</p>
        <p className="text-[15px] text-muted">All apps and records stay free forever. Paid plans only add more AI and more room for photos and files.</p>
        <p className="text-[15px]">Running an association, show or breed registry? <Link href="/business" className="underline">HorseGPT for your business</Link></p>
      </div>
      <FreeForEveryone />
      <ReplacesSection />
      <InviteEarnings />
    </div>
  );
}
