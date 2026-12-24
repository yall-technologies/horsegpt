import { SureButton } from "@core/ui/confirm-button";
import type { Metadata } from "next";
import Link from "next/link";
import { FeedMaker } from "./connect/feed-maker";
import { Button, Card, Icon, PageHeader, type IconName } from "@core/ui";
import { longDate, ymdIn } from "@/lib/care-dates";
import { listCameras } from "../services/list-cameras";
import { listFeeds } from "../services/list-feeds";
import { getTz } from "@core/config/tz";
import { revokeFeedAction } from "../actions/revoke-feed-action";

export const connectMetadata: Metadata = { title: "Connections" };

const LINKS: { href: string; icon: IconName; title: string; body: string }[] = [
  { href: "/connect/import", icon: "database", title: "Import rides, horses and health records", body: "GPX files from Equilab, Strava, Garmin and most watches, and CSV files from a spreadsheet or another app." },
  { href: "/connect/cameras", icon: "camera", title: "Barn cameras", body: "Watch your stall and barn cameras here. Your barn team can watch them too." },
  { href: "/support/data/export", icon: "file", title: "Download your data", body: "A copy of everything you've saved in HorseGPT, to keep or move." },
];

// What connects to HorseGPT today, and how.
export async function ConnectPage() {
  const tz = await getTz();
  const [feeds, cams] = await Promise.all([listFeeds(), listCameras()]);
  return (
    <div className="mx-auto grid max-w-[960px] gap-6">
      <PageHeader title="Connections" sub="Bring things into HorseGPT, and take your calendar and data out to other apps." />

      <ul className="grid gap-3 md:grid-cols-3">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex h-full gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={l.icon} size={22} /></span>
              <span className="grid gap-0.5"><span className="font-bold">{l.title}</span><span className="text-[15px] text-muted">{l.body}</span>
                {l.href === "/connect/cameras" && cams.rows.length > 0 && <span className="text-[15px] font-semibold">{cams.rows.length} {cams.rows.length === 1 ? "camera" : "cameras"}</span>}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="cal-h" className="grid gap-3">
        <h2 id="cal-h" className="text-[20px]">Your calendar in Google, Apple or Outlook</h2>
        <Card className="grid gap-4">
          <ol className="ml-5 list-decimal space-y-1.5">
            <li>Make a calendar link below and copy it.</li>
            <li><strong>Google Calendar</strong> (on a computer): Other calendars, then the plus sign, then From URL. Paste the link.</li>
            <li><strong>iPhone or iPad</strong>: tap &ldquo;Open in my calendar app&rdquo;, or Settings, Calendar, Accounts, Add Account, Other, Add Subscribed Calendar.</li>
            <li><strong>Outlook</strong>: Add calendar, then Subscribe from web.</li>
          </ol>
          <p className="text-[15px] text-muted">Your shots, farrier visits, trips and other dates show up there and update by themselves (most apps check every few hours). Changes are made here in HorseGPT.</p>
          <FeedMaker />
          {feeds.rows.length > 0 && (
            <div className="grid gap-2">
              <h3 className="text-[17px]">Calendar links that are on</h3>
              <ul className="grid divide-y divide-line rounded-[12px] border border-line">
                {feeds.rows.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1"><span className="font-semibold long-text">{f.label ?? "Calendar link"}</span>
                      <span className="block text-[14.5px] text-muted">Made {longDate(ymdIn(f.createdAt, tz))}{f.lastUsedAt ? ` · last read ${longDate(ymdIn(f.lastUsedAt, tz))}` : " · not used yet"}</span></span>
                    <form action={revokeFeedAction}>
                      <input type="hidden" name="id" value={f.id} />
                      <SureButton type="submit" size="sm" variant="danger" again="Tap again to turn off">Turn off</SureButton>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
