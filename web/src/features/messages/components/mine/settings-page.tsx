import Link from "next/link";
import { ButtonLink, PageHeader } from "@core/ui";
import { myPrefs } from "../../services/my-prefs";
import { PrefsForm } from "./prefs-form";

export async function MessageSettingsPage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Message settings" />
      <PrefsForm prefs={await myPrefs()} />
      <section className="grid gap-2 border-t border-line pt-4">
        <h2 className="text-[19px]">Notes and blocked members</h2>
        <p className="text-muted">Turn alerts for one chat on or off from its details. Alerts for everything are in your notification settings.</p>
        <div className="flex flex-wrap gap-2"><ButtonLink href="/notifications/settings" size="sm" icon="bell">Notification settings</ButtonLink><ButtonLink href="/safety" size="sm" icon="shield">Blocked members and reports</ButtonLink></div>
        <p className="text-[15px] text-muted">Your messages never train the AI. <Link href="/messages" className="font-semibold">Back to messages</Link></p>
      </section>
    </div>
  );
}
