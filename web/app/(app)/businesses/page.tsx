import type { Metadata } from "next";
import Link from "next/link";
import { getFacets, searchBusinesses, PAGE_SIZE, type Facet } from "@/lib/directory";
import { DIRECTORY_KINDS, DIRECTORY_KIND_LABEL, directoryHref, type DirectoryKind, type Listing, NON_EQUINE_LABEL, ratingText } from "@/lib/directory-core";
import { US_STATES } from "@/lib/states";
import { Badge, EmptyState, Icon, PageHeader, cx } from "@/components/ui";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Business directory" };

const stateName = (c: string | null) => US_STATES.find(([k]) => k === c)?.[1] ?? c;

export default async function DirectoryPage({ searchParams }: {
  searchParams: Promise<{ q?: string; state?: string; kind?: string; discipline?: string; group?: string; service?: string; sort?: string; open?: string; page?: string; msg?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 80);
  const state = sp.state && /^[A-Z]{2}$/.test(sp.state) ? sp.state : null;
  const kind = DIRECTORY_KINDS.includes(sp.kind as DirectoryKind) ? (sp.kind as DirectoryKind) : null;
  const discipline = sp.discipline ? sp.discipline.slice(0, 40) : null;
  const group = sp.group === "equine" || sp.group === "non_equine" ? sp.group : null;
  const service = sp.service ? sp.service.slice(0, 40) : null;
  const sort = sp.sort === "rating" ? "rating" : null;
  const openOnly = sp.open === "1";
  const page = Math.max(0, Math.min(199, Number.parseInt(sp.page ?? "0", 10) || 0));

  let rows: Listing[] = [];
  let total = 0;
  let facets: Facet[] = [];
  let failed = false;
  try {
    [{ rows, total }, facets] = await Promise.all([searchBusinesses({ q, state, kind, discipline, group, service, sort, openOnly, page }), getFacets()]);
  } catch {
    failed = true;
  }
  const states = facets.filter((f) => f.facet === "state").sort((a, b) => a.value.localeCompare(b.value));
  const disciplines = facets.filter((f) => f.facet === "discipline").sort((a, b) => Number(b.n) - Number(a.n));
  const services = facets.filter((f) => f.facet === "service").sort((a, b) => a.value.localeCompare(b.value));
  const shown = Number(facets.find((f) => f.facet === "total" && f.value === "shown")?.n ?? 0);

  // Which of these already have a HorseGPT page (claimed or not)
  const claimed = new Map<string, string>();
  if (rows.length) {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("directory_pages_for", { p_refs: rows.map((r) => r.listing_id) });
    for (const r of (data ?? []) as { directory_ref: string; claim_status: string }[]) claimed.set(r.directory_ref, r.claim_status);
  }
  const filters = { q, state, kind, discipline, group, service, sort, open: openOnly };

  return (
    <div className="mx-auto grid max-w-[960px] gap-5">
      <PageHeader title="Business directory"
        sub={shown ? `${shown.toLocaleString("en-US")} horse businesses: farms, trainers, vets, farriers, feed and tack stores and more. Public business details only.` : "Horse businesses: farms, trainers, vets, farriers, feed and tack stores and more."} />
      {sp.msg === "bad_invite" && <p role="alert" className="error-box">That claim link is used up or expired. Find the business below and claim it from its page.</p>}
      <form role="search" aria-label="Businesses" className="grid gap-3">
        <div className="flex gap-2">
          <label htmlFor="q" className="sr-only">Business name or town</label>
          <div className="relative min-w-0 flex-1">
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input id="q" name="q" type="search" defaultValue={q} className="input min-h-14 pl-12 md:min-h-12" maxLength={80} placeholder="Business name or town" />
          </div>
          <button className="inline-flex min-h-14 items-center rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft md:min-h-12">Search</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="field">
            <label htmlFor="state">State</label>
            <select id="state" name="state" defaultValue={state ?? ""} className="input min-h-14 md:min-h-12">
              <option value="">All states</option>
              {states.map((s) => <option key={s.value} value={s.value}>{stateName(s.value)} ({Number(s.n).toLocaleString("en-US")})</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="kind">Kind</label>
            <select id="kind" name="kind" defaultValue={kind ?? ""} className="input min-h-14 md:min-h-12">
              <option value="">All kinds</option>
              {DIRECTORY_KINDS.map((k) => <option key={k} value={k}>{DIRECTORY_KIND_LABEL[k]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="discipline">Discipline or service</label>
            <select id="discipline" name="discipline" defaultValue={discipline ?? ""} className="input min-h-14 md:min-h-12">
              <option value="">Any</option>
              {disciplines.map((d) => <option key={d.value} value={d.value}>{d.value}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="group">Horse or other</label>
            <select id="group" name="group" defaultValue={group ?? ""} className="input min-h-14 md:min-h-12">
              <option value="">All businesses</option>
              <option value="equine">Horse businesses</option>
              <option value="non_equine">{NON_EQUINE_LABEL}s</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="service">Service</label>
            <select id="service" name="service" defaultValue={service ?? ""} className="input min-h-14 md:min-h-12">
              <option value="">Any service</option>
              {services.map((s) => <option key={s.value} value={s.value}>{s.value} ({Number(s.n).toLocaleString("en-US")})</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="sort">Sort by</label>
            <select id="sort" name="sort" defaultValue={sort ?? ""} className="input min-h-14 md:min-h-12">
              <option value="">Best match</option>
              <option value="rating">Highest rated</option>
            </select>
          </div>
          <label htmlFor="open" className="flex min-h-14 items-center gap-3 md:min-h-12">
            <input id="open" name="open" type="checkbox" value="1" defaultChecked={openOnly} className="h-6 w-6" />
            <span>Open only</span>
          </label>
        </div>
      </form>

      {failed ? (
        <p role="alert" className="error-box">The directory didn&rsquo;t load. Check your signal and reload the page.</p>
      ) : rows.length === 0 ? (
        <EmptyState icon="search" title="No businesses match" body="Try another name, a nearby town, or fewer filters." />
      ) : (
        <>
          <p className="text-[15px] text-muted" aria-live="polite">
            {total.toLocaleString("en-US")} {total === 1 ? "business" : "businesses"} · showing {page * PAGE_SIZE + 1} to {Math.min(total, (page + 1) * PAGE_SIZE)}
          </p>
          <ul className="grid gap-2 md:grid-cols-2">
            {rows.map((b) => {
              const status = claimed.get(b.listing_id);
              return (
                <li key={b.listing_id}>
                  <Link href={`/businesses/${b.slug}`} className="flex min-h-[88px] items-center gap-4 rounded-[16px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side hover:text-ink">
                    <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[12px] border-[1.5px] border-dashed border-gold-line text-muted">
                      <Icon name="farm" size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold long-text">{b.name}</span>
                      <span className="block text-[15px] text-muted long-text">
                        {[b.type_label, [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
                      </span>
                      {ratingText(b) && <span className="block text-[15px]">{ratingText(b)}</span>}
                      {b.phone && <span className="block text-[15px] text-muted">{b.phone}</span>}
                      {b.closed && <Badge tone="warn" className="mt-1">Closed</Badge>}
                      {(b.services ?? []).slice(0, 3).map((s) => <Badge key={s} tone="neutral" className="mr-1 mt-1">{s}</Badge>)}
                      {b.listing_group === "non_equine" && <Badge tone="neutral" className="mt-1">{NON_EQUINE_LABEL}</Badge>}
                      {(status === "claimed" || status === "verified") && <Badge tone="ok" className="mt-1"><Icon name="check" size={14} />On HorseGPT</Badge>}
                    </span>
                    <Icon name="chevronRight" className="text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <nav aria-label="More results" className="flex justify-between gap-2">
            {page > 0 ? <Link href={directoryHref({ ...filters, page: page - 1 })} className={cx("inline-flex min-h-12 items-center gap-1 font-semibold")}><Icon name="chevronLeft" />Back</Link> : <span />}
            {(page + 1) * PAGE_SIZE < total && page < 199 ? <Link href={directoryHref({ ...filters, page: page + 1 })} className="inline-flex min-h-12 items-center gap-1 font-semibold">Next<Icon name="chevronRight" /></Link> : <span />}
          </nav>
        </>
      )}
      <p className="text-[14.5px] text-muted">Listings come from public business information (business websites and public maps). Is something wrong, or is this your business? Open its page.</p>
    </div>
  );
}
