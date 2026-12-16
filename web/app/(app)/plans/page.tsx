import type { Metadata } from "next";
import Link from "next/link";
import { getMyPlanRow, getPlanRows } from "@/lib/data/plans";
import { PlanPicker, type PaidInfo } from "@/components/plans/plan-picker";
import { ReplacesSection } from "@/components/plans/replaces-section";
import { InviteEarnings } from "@/components/plans/invite-earnings";
import { FreeForEveryone } from "@/components/plans/free-for-everyone";
import { PageHeader } from "@/components/ui";
import { getMe } from "@/lib/supabase/server";
import { toCatalog, type PlanSlug } from "@/lib/plans/catalog";
import { getSwitches } from "@/lib/switches";

export const metadata: Metadata = { title: "Plans" };

const day = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const [sp, rows, mine, me, sw] = await Promise.all([searchParams, getPlanRows(), getMyPlanRow(), getMe(), getSwitches()]);
  const plans = toCatalog(rows);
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
        }
      : null;
  const checkout = sp.checkout === "done" ? "done" : sp.checkout === "cancelled" ? "cancelled" : null;

  return (
    <div className="mx-auto grid max-w-[1032px] gap-10">
      <div className="grid gap-2">
        <PageHeader title="Plans" sub={<>You&rsquo;re on {name}. Everything in HorseGPT is free; plans only add more AI. Pick monthly or yearly, then a plan. <Link href="/legal/billing">Billing terms</Link></>} />
        {me?.isAdmin && <p role="note" data-testid="admin-no-limit" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">Admin: no limit. Admin accounts skip the daily question limit so you can test. Regular members on Free get 3 a day.</p>}
        <PlanPicker plans={plans} current={current} paid={paid} checkout={checkout} paused={sw.pausePaidSignups} />
        <p className="mt-2 text-[15px] text-muted">Your own horses, records and files stay yours to open and download on every plan, including Free.</p>
        <p className="text-[15px]">Running an association, show or breed registry? <Link href="/business" className="underline">HorseGPT for your business</Link></p>
      </div>
      <FreeForEveryone />
      <ReplacesSection />
      <InviteEarnings />
    </div>
  );
}
