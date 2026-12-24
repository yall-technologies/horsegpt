import "server-only";
import Link from "next/link";
import { getMyPlanRow } from "../services/get-my-plan-row";
import { getPlanRows } from "../services/get-plan-rows";
import { getTeamInvites } from "../services/get-team-invites";
import { getTeamSeats } from "../services/get-team-seats";
import { paysForTeam } from "../domain/team-seats";
import { PlanPicker, type PaidInfo } from "./plan-picker";
import { ReplacesSection } from "./replaces-section";
import { InviteEarnings } from "./invite-earnings";
import { FreeForEveryone } from "./free-for-everyone";
import { TeamInvites } from "./team-invites";
import { TeamSeats } from "./team-seats";
import { PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { toCatalog, type PlanSlug } from "../domain/plan-catalog";
import { getSwitches } from "@core/switches/get-switches";

const day = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;

export async function PlansPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const [sp, rows, mine, me, sw, held] = await Promise.all([searchParams, getPlanRows(), getMyPlanRow(), getMe(), getSwitches(), getTeamInvites()]);
  const plans = toCatalog(rows);
  const team = await getTeamSeats(mine);
  const paysTeam = paysForTeam(team.rows, me?.userId);
  const current = (plans.find((p) => p.slug === mine?.plan_slug)?.slug ?? "free") as PlanSlug;
  const name = plans.find((p) => p.slug === current)?.name ?? "Free";
  const paid: PaidInfo | null =
    current !== "free" && (mine?.source === "subscription" || mine?.source === "seat")
      ? {
          name,
          source: paysTeam ? "subscription" : mine.source,
          interval: mine.billing_interval === "year" ? "year" : mine.billing_interval === "month" ? "month" : null,
          renews: day(mine.current_period_end),
          cancelAtPeriodEnd: mine.cancel_at_period_end === true,
        }
      : null;
  const checkout = sp.checkout === "done" ? "done" : sp.checkout === "cancelled" ? "cancelled" : null;

  return (
    <div className="mx-auto grid max-w-[1032px] gap-10">
      <div className="grid gap-2">
        <PageHeader title="Plans" sub={<>You&rsquo;re on {name}. Everything in HorseGPT is free; plans only add more AI. Pick monthly or yearly, then a plan. <Link href="/legal/billing">Billing terms</Link></>} />
        {me?.isAdmin && <p role="note" data-testid="admin-no-limit" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">Admin: no limit. Admin accounts skip the daily question limit so you can test. Regular members on Free get 3 a day.</p>}
        <TeamInvites invites={held.rows} />
        <PlanPicker plans={plans} current={current} paid={paid} checkout={checkout} paused={sw.pausePaidSignups} />
        <p className="mt-2 text-[15px] text-muted">Your own horses, records and files stay yours to open and download on every plan, including Free.</p>
        <p className="text-[15px] text-muted">All apps and records stay free forever. Paid tiers only unlock Proactive AI and storage quotas from the plan table.</p>
        <p className="text-[15px]">Running an association, show or breed registry? <Link href="/business" className="underline">HorseGPT for your business</Link></p>
      </div>
      <TeamSeats seats={team.rows} planId={mine?.subscription_id ?? null} isOwner={paysTeam} />
      <FreeForEveryone />
      <ReplacesSection />
      <InviteEarnings />
    </div>
  );
}
