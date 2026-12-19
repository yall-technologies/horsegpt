import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Icon, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { giftPaymentsReady } from "@features/plans-billing/server";
import { socialSwitch } from "../../config/switches";
import { memberHandles } from "../../people/handles";
import { giftsReceived, myFanCounts, mySettings, tiersOf } from "../creator-data";
import { OneTap, SettingsForm, TierForm } from "../creator-forms";

export const studioEarningsMetadata: Metadata = { title: "Fan Club and earnings" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="grid gap-2 rounded-[16px] border border-line bg-card p-4"><h2>{title}</h2>{children}</section>;
}

// C39: set up Fan Club levels, gifts on or off, and see gifts. Payouts come from Plans and Billing.
export async function StudioEarningsScreen() {
  const me = await getMe();
  if (!me) redirect("/sign-in?next=/studio/earnings");
  const [tiers, counts, settings, gifts, clubOn, giftsOn] = await Promise.all([
    tiersOf(me.userId), myFanCounts(), mySettings(), giftsReceived(me.userId), socialSwitch("social_fan_club"), socialSwitch("social_gifts"),
  ]);
  const handles = await memberHandles(gifts.rows.map((g) => g.giver));
  const fans = [...counts.values()].reduce((a, b) => a + b, 0);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/feed" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed</Link>
      <PageHeader title="Fan Club and earnings" sub={fans === 1 ? "1 fan" : `${fans} fans`} />
      <Section title="On or off"><SettingsForm gifts={settings.gifts_on} club={settings.fan_club_on} /></Section>
      {clubOn && (
        <Section title="Fan Club levels">
          {tiers.rows.length === 0 && <p className="text-muted">Turn on Fan Club by adding a level. Fans-only posts go to everyone in any level.</p>}
          <ul className="grid gap-2">{tiers.rows.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line p-3">
              <span><strong>{t.name}</strong> · {counts.get(t.id) ?? 0} fans{t.price_ref ? " · Paid" : " · Free"}{t.active ? "" : " · Paused"}</span>
              <OneTap what="tier_on" hidden={{ tier: t.id, on: t.active ? "0" : "1" }} label={t.active ? "Pause" : "Open again"} />
            </li>
          ))}</ul>
          <TierForm />
        </Section>
      )}
      {giftsOn && (
        <Section title="Gifts and tips">
          {gifts.state === "error" ? <p className="text-muted">Gifts didn&rsquo;t load. Reload to try again.</p>
            : gifts.rows.length === 0 ? <p className="text-muted">No gifts yet.</p>
            : <ul className="grid gap-1">{gifts.rows.map((g) => {
              const h = handles.get(g.giver);
              return <li key={g.id} className="flex flex-wrap gap-x-2">{h ? <Link href={`/members/${h}`} className="font-semibold">A fan</Link> : <span className="font-semibold">A member</span>}<span className="text-muted">{new Date(g.created_at).toLocaleDateString()}</span>{g.note && <span className="long-text">&ldquo;{g.note}&rdquo;</span>}</li>;
            })}</ul>}
        </Section>
      )}
      <Section title="Payouts">
        {giftPaymentsReady() ? <p>Payouts and amounts live in Plans and Billing. <Link href="/money" className="font-semibold">Open Money</Link></p>
          : <p className="text-muted">Payments aren&rsquo;t switched on yet, so there are no payouts to show.</p>}
      </Section>
    </div>
  );
}
