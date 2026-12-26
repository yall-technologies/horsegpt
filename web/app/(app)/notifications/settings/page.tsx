import Link from "next/link";
import type { Metadata } from "next";
import { listPrefs } from "@/lib/data/social";
import { EmptyState, Icon, PageHeader } from "@core/ui";
import { PushToggle } from "@features/app-shell";
import { phoneAlertsOn } from "@features/app-shell/server";
import { AlertTimesCard } from "@features/today-reminders/server";
import { PrefsForm } from "@/components/social/prefs-form";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Notification settings" };

// SOC-22: what you're told about, in the app, by email and, once Admin turns phone alerts on, on your phone, by category.
export default async function NotificationSettingsPage() {
  const phones = await phoneAlertsOn();
  const prefs = await listPrefs(phones);
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <Link href="/notifications" className="mb-1 inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold"><Icon name="chevronLeft" size={18} />Notifications</Link>
      <PageHeader title="Notification settings" sub={`Pick what HorseGPT tells you about, ${phones ? "in the app, by email and on your phone" : "in the app and by email"}. Safety notices always show in the app.`} />
      {phones && <div className="mb-3"><PushToggle /></div>}
      {prefs.state === "missing" ? (
        <EmptyState icon="bell" title="Notification settings aren't switched on yet" body="For now you get the standard set." />
      ) : prefs.state === "error" ? (
        <LoadFailed what="your notification settings" href="/notifications/settings" />
      ) : prefs.rows.length === 0 ? (
        <EmptyState icon="bell" title="Nothing to set yet" body="Reload the page in a moment." action={{ label: "Reload", href: "/notifications/settings" }} />
      ) : (
        <PrefsForm prefs={prefs.rows} />
      )}
      <AlertTimesCard />
    </div>
  );
}
