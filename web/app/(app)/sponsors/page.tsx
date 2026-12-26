import Link from "next/link";
import type { Metadata } from "next";
import { getMe } from "@core/supabase/server";
import { SponsorBoard } from "@features/producer-office/server";
import { allSponsors, sponsorCards, sponsorsAllowed, upcomingEventSponsors, type EventSponsor } from "@/lib/data/services";
import { hostOf } from "@/lib/news-core";
import { Badge, Button, Card, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { SponsoredCard } from "@/components/sponsors/sponsored-card";
import { AddSponsorForm } from "@/components/sponsors/add-sponsor-form";
import { setSponsorStatus } from "./actions";

export const metadata: Metadata = { title: "Sponsors" };
const day = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function SponsorsPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const [me, { state }] = await Promise.all([getMe(), searchParams]);
  const [allowed, cards, events, admin] = await Promise.all([
    sponsorsAllowed(), sponsorCards(), upcomingEventSponsors(), me?.isAdmin ? allSponsors() : Promise.resolve(null),
  ]);
  const byEvent = new Map<string, { name: string; slug: string; starts_on: string; rows: EventSponsor[] }>();
  for (const s of events.rows) {
    if (!s.events) continue;
    const e = byEvent.get(s.events.id) ?? { ...s.events, rows: [] };
    e.rows.push(s);
    byEvent.set(s.events.id, e);
  }
  const eventList = [...byEvent.values()].sort((a, b) => a.starts_on.localeCompare(b.starts_on));

  return (
    <div className="mx-auto grid max-w-[720px] gap-6">
      <PageHeader title="Sponsors" sub="The businesses that help pay for HorseGPT and for horse events." />
      <Card tone="cream" className="grid gap-1 text-[15.5px]">
        <p className="font-semibold">How sponsors work on HorseGPT</p>
        <p>Every sponsor is labelled &ldquo;Sponsored&rdquo;. There is no ad network. For event sponsors we count who saw or opened them, and only totals are shown. Sponsors never see who you are, and members under 13 never see sponsors.</p>
      </Card>

      {!allowed ? (
        <EmptyState icon="shield" title="Sponsors aren't shown on this account" body="Accounts for children under 13 never see sponsors." />
      ) : (
        <>
          <section aria-labelledby="sp-h" className="grid gap-3">
            <h2 id="sp-h">HorseGPT sponsors</h2>
            {cards.state === "missing" ? (
              <p className="text-muted">Sponsors aren&rsquo;t switched on yet.</p>
            ) : cards.state === "error" ? (
              <LoadFailed what="the sponsors" href="/sponsors" />
            ) : cards.rows.length === 0 ? (
              <EmptyState icon="ribbon" title="No sponsors right now" body="When a business sponsors HorseGPT, it shows here and now and then in the news." />
            ) : (
              <ul className="grid gap-3">{cards.rows.map((s) => <li key={s.id}><SponsoredCard sponsor={s} /></li>)}</ul>
            )}
          </section>

          <section aria-labelledby="ev-h" className="grid gap-3">
            <h2 id="ev-h">Event sponsors</h2>
            {events.state === "error" ? (
              <LoadFailed what="event sponsors" href="/sponsors" />
            ) : eventList.length === 0 ? (
              <p className="text-muted">No upcoming events list sponsors yet. <Link href="/events">See events</Link>.</p>
            ) : (
              <ul className="grid gap-3">
                {eventList.map((e) => (
                  <li key={e.slug} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                    <p className="flex flex-wrap items-baseline gap-2"><span className="font-semibold long-text">{e.name}</span><span className="text-[14px] text-muted">{day(e.starts_on)}</span></p>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1">
                      {e.rows.map((s) => (
                        <li key={s.id} className="text-[15px]">
                          {s.website ? <a href={s.website} target="_blank" rel="noopener noreferrer sponsored">{s.name}<span className="sr-only"> (opens {hostOf(s.website)} in a new tab)</span></a> : s.name}
                          {s.level && <span className="text-muted"> · {s.level}</span>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <SponsorBoard state={state} />
        </>
      )}

      {admin && admin.state === "ok" && (
        <section aria-labelledby="ad-h" className="grid gap-3">
          <h2 id="ad-h">Manage sponsors <span className="text-[15px] font-normal text-muted">(admins only)</span></h2>
          {admin.rows.length > 0 && (
            <ul className="grid gap-2">
              {admin.rows.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="grid min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">{s.name}<Badge tone={s.status === "active" ? "ok" : "neutral"}>{s.status === "active" ? "Showing" : "Paused"}</Badge></span>
                    <span className="text-[14px] text-muted">{hostOf(s.website)}{s.ends_on ? ` · until ${day(s.ends_on)}` : ""}</span>
                  </span>
                  <form action={setSponsorStatus}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="status" value={s.status === "active" ? "paused" : "active"} />
                    <Button type="submit" size="sm" aria-label={`${s.status === "active" ? "Pause" : "Show"} ${s.name}`}>{s.status === "active" ? "Pause" : "Show again"}</Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <AddSponsorForm />
        </section>
      )}
    </div>
  );
}
