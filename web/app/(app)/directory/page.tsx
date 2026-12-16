import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { searchDirectory } from "@/lib/data/directory";
import { US_STATES, isState } from "@/lib/states";
import { Button, ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { DirCard } from "@/components/directory/dir-card";
import { NearMeButton } from "@/components/directory/near-me";
import { SERVICE_KINDS, SERVICE_LABEL, isServiceKind } from "@/components/directory/kinds";

export const metadata: Metadata = { title: "Find a pro" };

export default async function DirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; state?: string; city?: string; lat?: string; lng?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const kind = isServiceKind(sp.kind) ? sp.kind : "";
  const state = sp.state && isState(sp.state.toUpperCase()) ? sp.state.toUpperCase() : "";
  const city = (sp.city ?? "").trim().slice(0, 80);
  const lat = sp.lat && Math.abs(Number(sp.lat)) <= 90 ? Number(sp.lat) : null;
  const lng = sp.lng && Math.abs(Number(sp.lng)) <= 180 ? Number(sp.lng) : null;
  const near = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
  const r = await searchDirectory({ q, kind, state, city, lat: near ? lat : null, lng: near ? lng : null });
  const filtered = Boolean(q || kind || state || city);
  const self = `/directory?${new URLSearchParams(Object.entries({ q, kind, state, city }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Find a pro" sub="Vets, farriers, trainers, boarding barns, haulers and feed stores on HorseGPT."
        action={<ButtonLink href="/directory/list" icon="plus" className="max-md:hidden">List my business</ButtonLink>} />
      <form role="search" action="/directory" className="mb-4 grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <div className="field">
          <label htmlFor="dq">Name or what you need</label>
          <input id="dq" name="q" type="search" defaultValue={q} className="input min-h-14 text-[16.5px]" placeholder="For example: corrective shoeing" autoComplete="off" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="field">
            <label htmlFor="dkind">Kind</label>
            <select id="dkind" name="kind" defaultValue={kind} className="input">
              <option value="">Any kind</option>
              {SERVICE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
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
      ) : r.rows.length === 0 ? (
        <EmptyState icon="search" title={filtered ? "No one found" : "No businesses listed yet"}
          body={filtered
            ? `Nothing matched${kind ? ` for ${SERVICE_LABEL[kind].toLowerCase()}` : ""}${state ? ` in ${US_STATES.find(([c]) => c === state)?.[1]}` : ""}. Try a nearby town, any state, or fewer words.`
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
      <ButtonLink href="/directory/list" icon="plus" className="mt-4 w-full md:hidden">List my business</ButtonLink>
    </div>
  );
}
