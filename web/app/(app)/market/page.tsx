import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { matchesForYou, markAlertSeen, myAlerts, searchListings } from "@/lib/data/market";
import { activeFilterCount, describeFilters, filtersToQuery, isUuid, KIND_LABEL, marketHref, NO_PAYMENT_NOTE, PAGE_SIZE, parseFilters, TABS, tabOf } from "@/lib/market/core";
import { ButtonLink, EmptyState, Icon, PageHeader, cx } from "@core/ui";
import { CardGrid, Failed, ListingCard, MarketNav, NotOn } from "@/components/market/bits";
import { intentAction, parseIntent } from "@/lib/market/intent";
import { StandingStallions, BreedingStations } from "@/components/market/stallion-service-extras";
import { stallionDirectory } from "@/lib/data/breeding";
import { searchBusinesses } from "@/lib/directory";
import { FilterForm } from "@/components/market/filters";
import { Collapse, SaveSearch } from "@/components/market/forms";

export const metadata: Metadata = { title: "Marketplace" };

type SP = Record<string, string | string[] | undefined>;

// Browse: horses for sale, leases, rehoming, stallion service, tack, trailers and property. Filters live in the address.
export default async function MarketPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  // "Describe what you want": one sentence becomes filters (or the next step for a bid, a sale, a breeding).
  const ask = typeof sp.ask === "string" ? sp.ask.trim().slice(0, 300) : "";
  const asked = ask ? parseIntent(ask) : null;
  if (ask && asked?.flow === "browse") redirect(marketHref(asked.filters));
  if (ask && !asked) redirect(marketHref(parseFilters({}), { q: ask.slice(0, 80) }));
  const askAction = asked ? intentAction(asked) : null;
  const f = parseFilters(sp);
  const alertId = typeof sp.alert === "string" && isUuid(sp.alert) ? sp.alert : null;
  if (alertId) await markAlertSeen(alertId);
  const plain = activeFilterCount(f) === 0 && !f.kind && f.page === 1;
  const [r, alerts] = await Promise.all([searchListings(f), plain ? myAlerts() : Promise.resolve(null)]);
  // Stallion service: also list stallions members stand at stud (their stallion pages) and breeding stations from the business directory.
  const ssOn = f.kind === "stallion_service";
  const ship = ssOn && typeof sp.ship === "string" && ["fresh_cooled", "frozen", "live_cover", "ai_on_farm"].includes(sp.ship) ? sp.ship : "";
  const [standing, stations] = ssOn ? await Promise.all([
    stallionDirectory(f.q, 50),
    searchBusinesses({ type: "breeder", q: f.q, state: f.state || null, breed: f.breed || null, discipline: f.discipline || null, limit: 12 }).then((x) => x.rows).catch(() => []),
  ]) : [null, []];
  const standingRows = (standing?.rows ?? []).filter((s) =>
    (!f.state || s.state === f.state) && (!f.breed || (s.breed ?? "").toLowerCase().includes(f.breed.toLowerCase()))
    && (f.minPrice == null || (s.fee_cents != null && s.fee_cents >= f.minPrice * 100)) && (f.maxPrice == null || (s.fee_cents != null && s.fee_cents <= f.maxPrice * 100))
    && (!ship || (s.methods ?? []).includes(ship)));
  const extras = standingRows.length + stations.length;
  const matches = alerts && alerts.rows.length && r.state === "ok" ? await matchesForYou(alerts.rows) : [];
  const total = r.rows[0]?.total_count ?? r.rows.length;
  const from = (f.page - 1) * PAGE_SIZE + 1;
  const to = from + r.rows.length - 1;
  const tab = tabOf(f.kind);
  const tabDef = TABS.find((t) => t.key === tab)!;
  const n = activeFilterCount(f);
  const query = filtersToQuery({ ...f, page: 1 });

  return (
    <div className="mx-auto grid max-w-[1180px] gap-1">
      <PageHeader title="Marketplace" action={<ButtonLink href="/market/new" variant="primary" size="sm" icon="plus">Sell</ButtonLink>} />
      <MarketNav current="browse" />
      <form method="get" action="/market" role="search" aria-label="Describe what you want" className="mb-3 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="ask-box" className="sr-only">Describe what you want</label>
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input id="ask-box" name="ask" type="search" autoComplete="off" maxLength={300} defaultValue={ask} placeholder="Heel horse under $15,000"
            className="min-h-12 w-full rounded-full bg-card pl-12 pr-4 text-[16px]" />
        </div>
        <button type="submit" aria-label="Find it" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-teal text-white hover:bg-teal-dark"><Icon name="arrowRight" size={22} /></button>
      </form>
      {askAction && (
        <p role="status" className="mb-3 flex flex-wrap items-center gap-3 rounded-[12px] border border-line bg-card px-3.5 py-3">
          <span className="min-w-0 flex-1">That sounds like something to do, not a search.</span>
          <ButtonLink href={askAction.href} variant="primary">{askAction.label}</ButtonLink>
        </p>
      )}

      <nav aria-label="What you're looking for" className="-mx-1 mb-3 overflow-x-auto">
        <ul className="flex min-w-max gap-2 px-1">
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <li key={t.key}>
                <Link href={marketHref(f, { kind: t.kinds[0] ?? null })} aria-current={on ? "page" : undefined}
                  className={cx("inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-semibold no-underline",
                    on ? "bg-ink text-white hover:text-white" : "bg-soft text-ink hover:bg-line hover:text-ink")}>{t.label}</Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {tabDef.kinds.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Kind of ad">
          {tabDef.kinds.map((k) => (
            <Link key={k} href={marketHref(f, { kind: k })} aria-current={f.kind === k ? "true" : undefined}
              className={cx("inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-semibold no-underline",
                f.kind === k ? "bg-teal-soft text-teal-ink" : "bg-soft text-ink hover:bg-line hover:text-ink")}>{KIND_LABEL[k]}</Link>
          ))}
        </div>
      )}

      {matches.length > 0 && (
        <section aria-labelledby="matches-h" className="mb-5 grid gap-3">
          <div className="flex items-end gap-2">
            <h2 id="matches-h" className="flex-1 text-[19px]">Matches for you</h2>
            <Link href="/market/saved" className="inline-flex min-h-11 items-center font-semibold">Your saved searches</Link>
          </div>
          <ul aria-label="Matches for your saved searches" className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
            {matches.map((c) => <li key={c.id} className="w-[230px] shrink-0 snap-start md:w-[250px]"><ListingCard c={c} compact /></li>)}
          </ul>
        </section>
      )}

      <div className="grid gap-5 md:grid-cols-[260px_1fr] md:items-start">
        <aside className="hidden md:block md:sticky md:top-2" aria-label="Filters">
          <h2 className="mb-2 text-[17px]">Filters</h2>
          <FilterForm f={f} idp="fl" ship={ship} />
        </aside>

        <div className="grid min-w-0 gap-3">
          <div className="md:hidden">
            <Collapse summary={<><Icon name="filter" />Filters and sort{n ? ` (${n} on)` : ""}</>}><FilterForm f={f} idp="fp" ship={ship} /></Collapse>
          </div>
          {r.state === "error" ? <Failed what="the marketplace" href={marketHref(f)} />
            : r.state === "missing" ? <NotOn what="The marketplace" action={{ label: "Post the first ad", href: "/market/new" }} />
            : !r.rows.length && extras === 0 ? (
              <EmptyState icon="search" title={n || f.kind ? "No ads match these filters" : "No ads yet"}
                body={n || f.kind ? "Try fewer filters, or save this search and we'll show you new matches as they're posted." : "Be the first: post a horse, tack or a trailer in about two minutes."}
                action={n || f.kind ? { label: "Clear filters", href: "/market" } : { label: "Post an ad", href: "/market/new" }}>
                {(n > 0 || f.kind) && <div className="w-full max-w-xs"><SaveSearch query={query} label={describeFilters(f)} /></div>}
              </EmptyState>
            ) : (
              <>
                {standingRows.length > 0 && <StandingStallions rows={standingRows} />}
                {stations.length > 0 && <BreedingStations rows={stations} />}
                {r.rows.length > 0 && ssOn && extras > 0 && <h2 className="text-[19px]">Ads from members</h2>}
                {r.rows.length > 0 && (<>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="flex-1 text-[15px] text-muted num" role="status">{total > r.rows.length || f.page > 1 ? `Showing ${from} to ${to} of ${total.toLocaleString()}` : `${total} ad${total === 1 ? "" : "s"}`} · {describeFilters(f)}</p>
                  <div className="w-full md:w-auto"><SaveSearch query={query} label={describeFilters(f)} /></div>
                </div>
                <CardGrid label="Ads">{r.rows.map((c) => <li key={c.id}><ListingCard c={c} /></li>)}</CardGrid>
                </>)}
                {(f.page > 1 || to < total) && (
                  <nav aria-label="More ads" className="flex items-center justify-between gap-2 pt-2">
                    {f.page > 1 ? <ButtonLink href={marketHref(f, { page: f.page - 1 })} icon="chevronLeft">Previous page</ButtonLink> : <span />}
                    <span className="text-[15px] text-muted">Page {f.page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
                    {to < total ? <ButtonLink href={marketHref(f, { page: f.page + 1 })} variant="secondary">Next page<Icon name="chevronRight" /></ButtonLink> : <span />}
                  </nav>
                )}
              </>
            )}
        </div>
      </div>
      <p className="mt-6 text-[14.5px] text-muted">{NO_PAYMENT_NOTE} Meet the horse, and have your own vet check it, before any money changes hands.</p>
    </div>
  );
}
