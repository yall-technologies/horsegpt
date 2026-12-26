import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CardGrid, Failed, ListingCard, MarketNav, NotOn } from "@/components/market/bits";
import { Badge, buttonClass, ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { myAlerts } from "@/lib/data/market";
import { filtersFromAlert, filtersToQuery, isUuid, sinceWords, usd } from "@/lib/market/core";
import { alertsWithCounts, COUNT_UP_TO, savedAds, type AlertWithCount } from "../data/saved-reads";
import { CompareTable } from "./saved-compare";
import { AlertControls, SavedNote } from "./saved-forms";
import { linkClass } from "./section";

export type SavedParams = { open?: string | string[]; compare?: string | string[] };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const resultsHref = (id: string, filters: unknown) => {
  const q = filtersToQuery({ ...filtersFromAlert(filters), sort: "new" });
  return `/market?${q}${q ? "&" : ""}alert=${id}`;
};

async function compareMax() {
  try { return (await liveNumbers(["ad_compare_max"])).ad_compare_max; } catch { return 0; }
}

function Count({ a }: { a: AlertWithCount }) {
  if (a.how_often === "off") return <Badge>Paused</Badge>;
  if (a.state !== "ok") return <Badge>Can&rsquo;t check right now</Badge>;
  if (!a.newCount) return <Badge>No new matches</Badge>;
  return <Badge tone="gold"><span>{a.newCount >= COUNT_UP_TO ? `${COUNT_UP_TO}+` : a.newCount}</span><span>{a.newCount === 1 ? "new match" : "new matches"}</span></Badge>;
}

// Saved ads (hearts) and saved searches with how many new ads match each.
export async function SavedPage({ params }: { params: SavedParams }) {
  const [saves, alerts, max, noticesOn] = await Promise.all([savedAds(), myAlerts(), compareMax(), readLiveFlag("market_alerts")]);
  const open = typeof params.open === "string" && isUuid(params.open) ? params.open : "";
  const opened = open ? alerts.rows.find((a) => a.id === open) : undefined;
  if (opened) redirect(resultsHref(opened.id, opened.filters)); // Browse marks it seen.
  const withCounts = alerts.state === "ok" ? await alertsWithCounts(alerts.rows) : [];
  const live = saves.rows.filter((s) => s.listing);
  const gone = saves.rows.length - live.length;

  const ticked = [params.compare ?? []].flat().flatMap((v) => v.split(",")).filter(isUuid);
  const picked = [...new Set(ticked)].map((id) => live.find((s) => s.listing_id === id)?.full).filter((a) => a != null);
  const comparing = max > 0 && picked.length > 1 ? picked.slice(0, max) : [];
  const canCompare = max > 0 && live.length > 1;

  return (
    <div className="mx-auto grid max-w-[1080px] gap-1">
      <PageHeader title="Saved" sub="Ads you saved and the searches we watch for you." />
      <MarketNav current="saved" />

      {open && alerts.state === "ok" && <p role="status" className="mb-3">That saved search isn&rsquo;t there any more.</p>}
      <div aria-live="polite" className="grid gap-3">
        {ticked.length === 1 && <p>Tick at least two ads to put them side by side.</p>}
        {max > 0 && picked.length > max && <p className="flex gap-x-1"><span>Only this many ads fit side by side:</span><span className="num">{max}</span></p>}
        {comparing.length > 0 && <div className="mb-4"><CompareTable ads={comparing} /></div>}
      </div>

      <section aria-labelledby="searches-h" className="mb-6 grid gap-3">
        <h2 id="searches-h" className="text-[19px]">Saved searches</h2>
        {!noticesOn && <p className="text-[15px] text-muted">Notices about new ads are switched off right now. Your saved searches still work.</p>}
        {alerts.state === "error" ? <Failed what="your saved searches" href="/market/saved" />
          : alerts.state === "missing" ? <NotOn what="Saved searches" />
          : !withCounts.length ? (
            <EmptyState icon="bell" title="No saved searches yet" body={<>Set filters on <Link href="/market" className="underline">Browse</Link>, then tap &ldquo;Tell me about new matches&rdquo;. New ads that match show up here.</>} />
          ) : (
            <ul className="grid gap-2" aria-label="Saved searches">
              {withCounts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={resultsHref(a.id, a.filters)} className="block min-h-11 font-semibold long-text">{a.label}</Link>
                    <span className="flex flex-wrap items-center gap-2 text-[15px] text-muted"><Count a={a} />Saved {sinceWords(a.created_at)}</span>
                  </div>
                  <AlertControls id={a.id} label={a.label} often={a.how_often} />
                </li>
              ))}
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
              {canCompare && (
                <form id="compare-form" method="get" action="/market/saved" className="flex flex-wrap items-center gap-3">
                  <button type="submit" className={buttonClass("secondary", "sm")}>Compare ticked ads</button>
                  <span className="flex gap-x-1 text-[15px] text-muted"><span>Most at once:</span><span className="num">{max}</span></span>
                </form>
              )}
              <CardGrid label="Saved ads">
                {live.map((s) => (
                  <li key={s.listing_id} className="grid content-start gap-2">
                    <ListingCard c={s.listing!} />
                    {s.listing!.was_cents != null && s.listing!.was_cents > (s.listing!.price_cents ?? 0) && <p><Badge tone="ok">Price dropped</Badge></p>}
                    {s.special && (
                      <div className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">
                        <p className="flex flex-wrap gap-x-1 font-semibold"><span>A special price for you:</span><span className="num">{usd(s.special.amount_cents)}</span></p>
                        <p className="flex gap-x-1 text-[15px]"><span>Good until</span><span>{day(s.special.expires_at)}</span></p>
                        <ButtonLink href={`/market/${s.listing_id}`} variant="primary">Buy at this price</ButtonLink>
                      </div>
                    )}
                    {canCompare && (
                      <label className="flex min-h-11 items-center gap-3 font-semibold">
                        <input type="checkbox" form="compare-form" name="compare" value={s.listing_id} defaultChecked={comparing.some((c) => c.id === s.listing_id)}
                          aria-label={`Compare: ${s.listing!.title}`} className="h-5 w-5" />
                        <span>Compare</span>
                      </label>
                    )}
                    <SavedNote listing={s.listing_id} note={s.note ?? ""} title={s.listing!.title} />
                  </li>
                ))}
              </CardGrid>
              {gone > 0 && <p className="flex gap-x-1 text-[15px] text-muted"><span>Saved ads that have sold or been taken down:</span><span className="num">{gone}</span></p>}
              <p className="text-[15px]"><Link href="/market" className={linkClass}>Browse more ads</Link></p>
            </>
          )}
      </section>
    </div>
  );
}
