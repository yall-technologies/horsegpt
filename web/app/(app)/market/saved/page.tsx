import { SureButton } from "@core/ui/confirm-button";
import type { Metadata } from "next";
import Link from "next/link";
import { alertsWithCounts, myAlerts, mySaves } from "@/lib/data/market";
import { filtersFromAlert, filtersToQuery, sinceWords } from "@/lib/market/core";
import { Badge, Button, EmptyState, Icon, PageHeader } from "@core/ui";
import { CardGrid, Failed, ListingCard, MarketNav, NotOn } from "@/components/market/bits";
import { removeAlertAction } from "../actions";

export const metadata: Metadata = { title: "Saved ads and searches" };

// Saved ads (hearts) and saved searches with how many new ads match each.
export default async function SavedPage() {
  const [saves, alerts] = await Promise.all([mySaves(), myAlerts()]);
  const withCounts = alerts.state === "ok" ? await alertsWithCounts(alerts.rows) : [];
  const live = saves.rows.filter((s) => s.listing);
  const gone = saves.rows.length - live.length;

  return (
    <div className="mx-auto grid max-w-[1080px] gap-1">
      <PageHeader title="Saved" sub="Ads you saved and the searches we watch for you." />
      <MarketNav current="saved" />

      <section aria-labelledby="searches-h" className="mb-6 grid gap-3">
        <h2 id="searches-h" className="text-[19px]">Saved searches</h2>
        {alerts.state === "error" ? <Failed what="your saved searches" href="/market/saved" />
          : alerts.state === "missing" ? <NotOn what="Saved searches" />
          : !withCounts.length ? (
            <EmptyState icon="bell" title="No saved searches yet" body={<>Set filters on <Link href="/market" className="underline">Browse</Link>, then tap &ldquo;Tell me about new matches&rdquo;. New ads that match show up here.</>} />
          ) : (
            <ul className="grid gap-2" aria-label="Saved searches">
              {withCounts.map((a) => {
                const q = filtersToQuery({ ...filtersFromAlert(a.filters), sort: "new" });
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <Link href={`/market?${q}${q ? "&" : ""}alert=${a.id}`} className="block font-semibold long-text">{a.label}</Link>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-[15px] text-muted">
                        {a.state !== "ok" ? <Badge>Can&rsquo;t check right now</Badge>
                          : a.newCount ? <Badge tone="gold">{a.newCount >= 50 ? "50+" : a.newCount} new match{a.newCount === 1 ? "" : "es"}</Badge> : <Badge>No new matches</Badge>}
                        Saved {sinceWords(a.created_at)}
                      </span>
                    </div>
                    <form action={removeAlertAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <SureButton type="submit" size="icon" variant="ghost" aria-label={`Stop watching: ${a.label}`}><Icon name="trash" /></SureButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
      </section>

      <section aria-labelledby="ads-h" className="grid gap-3">
        <h2 id="ads-h" className="text-[19px]">Saved ads</h2>
        {saves.state === "error" ? <Failed what="your saved ads" href="/market/saved" />
          : saves.state === "missing" ? <NotOn what="Saved ads" />
          : !live.length ? (
            <EmptyState icon="heart" title={gone ? "Your saved ads have sold or been taken down" : "No saved ads yet"}
              body="Tap the heart on any ad to keep it here." action={{ label: "Browse the marketplace", href: "/market" }} />
          ) : (
            <>
              <CardGrid label="Saved ads">{live.map((s) => <li key={s.listing_id}><ListingCard c={s.listing!} /></li>)}</CardGrid>
              {gone > 0 && <p className="text-[15px] text-muted">{gone} saved ad{gone === 1 ? " has" : "s have"} sold or been taken down.</p>}
            </>
          )}
      </section>
    </div>
  );
}
