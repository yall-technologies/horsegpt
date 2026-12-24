import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { searchDirectory } from "@/lib/data/directory";
import { memberSpelling } from "@/lib/data/spelling";
import { withSpelling } from "@/lib/spelling-core";
import { SpellingNote } from "@/components/entities/spelling-note";
import { US_STATES, isState } from "@core/config/states";
import { Button, ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { DirCard } from "@/components/directory/dir-card";
import { NearMeButton } from "@/components/directory/near-me";
import { TrackOnView } from "@features/admin-support";
import { isServiceKind } from "@/components/directory/kinds";
import { searchBusinesses } from "@/lib/directory";
import { BUSINESS_TYPE_LABEL, DISCIPLINES, PRO_KIND_TO_TYPE, PRO_TYPES, TYPE_TO_PRO_KIND, directoryHref, isBusinessType, milesText, ratingText, typeLabel, type BusinessType, type Listing } from "@/lib/directory-core";
import { Badge, Icon } from "@core/ui";
import { DirectoryChips } from "@features/horsepages/server";

// Business directory listings that fit the same search (83k public listings, yalls-backend). Joined here so
// "Find a pro" shows both members' own pages and every listed business nearby (Dec 16 2026, directory step 4).
// Both halves use the same business types (Dec 16 type sort): the directory by its main type or extra tags.
async function directoryMatches(o: { q: string; type: BusinessType | ""; discipline: string; state: string; city: string; lat: number | null; lng: number | null }): Promise<{ rows: Listing[]; total: number; failed: boolean }> {
  try {
    const r = await searchBusinesses({
      q: o.q || o.city, state: o.state || null, type: o.type || null, discipline: o.discipline || null, group: "equine", openOnly: true,
      lat: o.lat, lng: o.lng, radiusKm: 160, limit: 12,
    });
    return { ...r, failed: false };
  } catch {
    return { rows: [], total: 0, failed: true };
  }
}

export const metadata: Metadata = { title: "Find a pro" };

export default async function DirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; discipline?: string; state?: string; city?: string; lat?: string; lng?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  // ?kind= takes a business type; older links with a member page kind (chiropractor, breeding_station...) still work
  const type: BusinessType | "" = isBusinessType(sp.kind) ? sp.kind : isServiceKind(sp.kind) ? PRO_KIND_TO_TYPE[sp.kind] ?? "" : "";
  const kind = type;
  const proKind = type ? TYPE_TO_PRO_KIND[type] ?? null : null;
  const discipline = DISCIPLINES.includes(sp.discipline as (typeof DISCIPLINES)[number]) ? sp.discipline! : "";
  const state = sp.state && isState(sp.state.toUpperCase()) ? sp.state.toUpperCase() : "";
  const city = (sp.city ?? "").trim().slice(0, 80);
  const lat = sp.lat && Math.abs(Number(sp.lat)) <= 90 ? Number(sp.lat) : null;
  const lng = sp.lng && Math.abs(Number(sp.lng)) <= 180 ? Number(sp.lng) : null;
  const near = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
  const find = (words: string) => Promise.all([
    type && !proKind ? Promise.resolve<Awaited<ReturnType<typeof searchDirectory>>>({ rows: [], state: "ok" }) : searchDirectory({ q: words, kind: proKind, state, city, lat: near ? lat : null, lng: near ? lng : null }),
    directoryMatches({ q: words, type, discipline, state, city, lat: near ? lat : null, lng: near ? lng : null }),
  ]);
  const { found: [r, biz], spelling } = await withSpelling(q, find, ([own, listed]) => own.state === "ok" && !own.rows.length && !listed.rows.length, (words) => memberSpelling(words, ["page"]));
  const bizMore = directoryHref({ q: q || city, state: state || null, type: type || null, discipline: discipline || null, group: "equine", open: true, lat: near ? lat : null, lng: near ? lng : null, mi: near ? 100 : null });
  const filtered = Boolean(q || kind || discipline || state || city);
  const self = `/directory?${new URLSearchParams(Object.entries({ q, kind, discipline, state, city }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Find a pro" sub="Vets, farriers, trainers, boarding barns, haulers and feed stores on HorseGPT."
        action={<ButtonLink href="/directory/list" icon="plus" className="max-md:hidden">List my business</ButtonLink>} />
      <SpellingNote typed={q} spelling={spelling} />
      <DirectoryChips q={q} />
      <form role="search" action="/directory" className="mb-4 grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <div className="field">
          <label htmlFor="dq">Name or what you need</label>
          <input id="dq" name="q" type="search" defaultValue={q} className="input min-h-14 text-[16.5px]" placeholder="For example: corrective shoeing" autoComplete="off" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="field">
            <label htmlFor="ddisc">Discipline</label>
            <select id="ddisc" name="discipline" defaultValue={discipline} className="input">
              <option value="">Any discipline</option>
              {DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dkind">Kind</label>
            <select id="dkind" name="kind" defaultValue={kind} className="input">
              <option value="">Any kind</option>
              {PRO_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dstate">State</label>
            <select id="dstate" name="state" defaultValue={state} className="input">
              <option value="">Any state</option>
              {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dcity">Town</label>
            <input id="dcity" name="city" defaultValue={city} className="input" maxLength={80} autoComplete="address-level2" />
          </div>
        </div>
        {near && <><input type="hidden" name="lat" value={String(lat)} /><input type="hidden" name="lng" value={String(lng)} /></>}
        <div className="flex flex-wrap items-start gap-2">
          <Button type="submit" variant="primary" icon="search">Search</Button>
          <Suspense fallback={null}><NearMeButton /></Suspense>
          {(filtered || near) && <Link href="/directory" className="inline-flex min-h-12 items-center px-2 font-semibold">Clear</Link>}
        </div>
      </form>

      {r.state === "missing" ? (
        <EmptyState icon="search" title="The directory isn't switched on yet"
          body="Soon you can find vets, farriers, trainers and barns here, and save them to your own list." action={{ label: "See your own pros", href: "/care" }} />
      ) : r.state === "error" ? (
        <LoadFailed what="the directory" href={self} />
      ) : r.rows.length === 0 && biz.rows.length > 0 ? (
        <p className="rounded-[16px] border border-line bg-card p-4 text-[15.5px]" role="status">No HorseGPT member pages match yet. Listed businesses that match are below.</p>
      ) : r.rows.length === 0 ? (
        <EmptyState icon="search" title={filtered ? "No one found" : "No businesses listed yet"}
          body={filtered
            ? `Nothing matched${type ? ` for ${(BUSINESS_TYPE_LABEL[type] ?? "").toLowerCase()}` : ""}${state ? ` in ${US_STATES.find(([c]) => c === state)?.[1]}` : ""}. Try a nearby town, any state, or fewer words.`
            : "When vets, farriers, trainers and barns list their HorseGPT page, they show here."}
          action={{ label: "List my business", href: "/directory/list" }} />
      ) : (
        <>
          <p className="mb-2 text-[15px] text-muted" role="status">{r.rows.length === 40 ? "Showing the first 40" : `${r.rows.length} found`}{near ? ", nearest first" : ""}.</p>
          <ul className="grid gap-3" aria-label="Businesses found">
            {r.rows.map((e) => <li key={e.id}><DirCard e={e} /></li>)}
          </ul>
          <p className="mt-4 text-[14px] text-muted">Listings are made by each business. Check licenses and references yourself before you book.</p>
        </>
      )}
      <section aria-labelledby="biz-h" className="mt-6 grid gap-2">
        <h2 id="biz-h">From the business directory</h2>
        {!biz.failed && <TrackOnView event="directory_search" props={{ surface: "find_a_pro", has_query: Boolean(q || city), type: type || null, discipline: discipline || null, state: state || null, near_me: near, results: biz.total }} />}
        {biz.failed ? (
          <p className="text-[15px] text-muted">The business directory didn&rsquo;t load. <Link href={bizMore} className="underline">Open it</Link> to try again.</p>
        ) : biz.rows.length === 0 ? (
          <p className="text-[15px] text-muted">No listed businesses match this search{near ? " within 100 miles" : ""}. <Link href="/businesses" className="underline">Browse the whole directory</Link>.</p>
        ) : (
          <>
            <p className="text-[15px] text-muted" role="status">{biz.total.toLocaleString("en-US")} listed {biz.total === 1 ? "business matches" : "businesses match"}{near ? ", nearest first" : ""}. Public business details; they may not be on HorseGPT yet.</p>
            <ul className="grid gap-2 md:grid-cols-2" aria-label="Listed businesses">
              {biz.rows.map((b) => (
                <li key={b.listing_id}>
                  <Link href={`/businesses/${b.slug}`} className="flex min-h-[80px] items-center gap-3 rounded-[16px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold long-text">{b.name}</span>
                      <span className="block text-[15px] text-muted long-text">{[typeLabel(b.main_type) ?? b.type_label, b.disciplines?.length ? b.disciplines.slice(0, 2).join(", ") : null, [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                      {milesText(b.distance_km) && <span className="block text-[15px] font-semibold">{milesText(b.distance_km)}</span>}
                      {ratingText(b) && <span className="block text-[15px]">{ratingText(b)}</span>}
                      {(b.type_tags ?? []).map(typeLabel).filter(Boolean).slice(0, 2).map((t) => <Badge key={t!} tone="neutral" className="mr-1 mt-1">{t}</Badge>)}
                    </span>
                    <Icon name="chevronRight" className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
            {biz.total > biz.rows.length && <Link href={bizMore} className="inline-flex min-h-12 items-center gap-1 font-semibold">See all {biz.total.toLocaleString("en-US")} in the business directory<Icon name="chevronRight" /></Link>}
          </>
        )}
      </section>
      <ButtonLink href="/directory/list" icon="plus" className="mt-4 w-full md:hidden">List my business</ButtonLink>
    </div>
  );
}
