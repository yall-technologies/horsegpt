import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { normName } from "@/lib/entity-core";
import { searchHorses, getFoals, RegistryUnavailable, REGISTRY_SOURCE, type HorseHit, type Foal } from "@/lib/registry";
import { getMyHorses, horseHref } from "@/lib/data/horses";
import { HorseCard, horseLine, titleCase } from "@/components/horses/horse-card";
import { MyHorsesList } from "@/components/horses/my-horses-list";
import { ButtonLink, EmptyState, Icon, PageHeader } from "@core/ui";
import { PocketPanel } from "@features/stablebook/server";

export const metadata: Metadata = { title: "Horses" };

export default async function HorsesPage({ searchParams }: { searchParams: Promise<{ q?: string; foals?: string }> }) {
  const { q = "", foals } = await searchParams;
  const query = q.trim();
  const me = (await getMe())!;
  let hits: HorseHit[] = [];
  let foalRows: Foal[] = [];
  let problem: string | null = null;
  try {
    if (foals) foalRows = await getFoals(foals);
    else if (query.length >= 2) hits = await searchHorses(query);
  } catch (e) {
    problem = e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now.";
  }
  const mine = await getMyHorses();
  const searching = Boolean(foals) || query.length >= 2;
  // 2.106: searching used to look only in the registry and hid your own horses. Your horses that match (registered or
  // barn name) now come first, so "Bear" finds SAMPLE NOBLE GROVE.
  const want = normName(query);
  const myHits = searching && !foals && want && mine.state !== "error"
    ? mine.rows.filter((h) => [h.name, h.barn_name].some((n) => n && normName(n).includes(want))) : [];

  return (
    <div className="mx-auto grid max-w-[960px] gap-6 bg-main text-ink">
      <PageHeader title="Horses" sub="Look up any registered horse and its pedigree, or open one of yours." />

      <form role="search" aria-label="Horse registry" className="grid gap-2">
        <label htmlFor="q" className="font-semibold">Registered name</label>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input id="q" name="q" type="search" defaultValue={query} minLength={2} maxLength={80} autoComplete="off"
              aria-describedby="q-hint" placeholder="For example: Sample Dusty Echo"
              className="input min-h-14 pl-12 text-[17px] md:min-h-12 md:text-base" />
          </div>
          <button className="inline-flex min-h-14 items-center justify-center rounded-[12px] border-[1.5px] border-teal bg-teal px-5 font-semibold text-white hover:bg-teal-dark md:min-h-12">
            Search horses
          </button>
        </div>
        <p id="q-hint" className="text-[14px] text-muted">Source: {REGISTRY_SOURCE}. Shows up to 25 matches.</p>
      </form>
      {myHits.length > 0 && (
        <section aria-labelledby="mine-hits" className="grid gap-3">
          <h2 id="mine-hits">Your horses</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {myHits.map((h) => (
              <HorseCard key={h.id} href={horseHref(h)} name={h.name} callName={h.barn_name}
                details={horseLine(h.breed, h.foal_year, [h.color, h.sex].filter(Boolean).join(" "))} />
            ))}
          </ul>
        </section>
      )}

      {problem && (
        <div role="alert" className="error-box">
          <p className="font-semibold">Search didn&rsquo;t work</p>
          <p>{problem} Check your signal and search again in a minute. Your own horses below still work.</p>
        </div>
      )}

      {!problem && foals && (
        <section aria-labelledby="foals" className="grid gap-3">
          <h2 id="foals" className="long-text">Foals listed under {titleCase(foals)}</h2>
          {foalRows.length === 0 ? (
            <EmptyState icon="horse" title="No foals found" body="The registry copy lists no foals with that exact sire or dam name."
              action={{ label: "Search another horse", href: "/horses" }} />
          ) : (
            <ul className="grid gap-2 md:grid-cols-2">
              {foalRows.map((f) => (
                <HorseCard key={f.horse_id} href={`/horses/${encodeURIComponent(f.horse_id)}?name=${encodeURIComponent(f.name)}`} name={f.name}
                  details={horseLine(f.breed, f.foaled, f.parent === "S" ? "by this sire" : "out of this dam")} />
              ))}
            </ul>
          )}
        </section>
      )}

      {!problem && !foals && query.length >= 2 && (
        <section aria-labelledby="results" className="grid gap-3">
          <h2 id="results">{hits.length === 0 ? "No matches" : `${hits.length} ${hits.length === 1 ? "match" : "matches"} for “${query}”`}</h2>
          {hits.length === 0 ? (
            <EmptyState icon="search" title={`No horses named like “${query}”`}
              body="Check the spelling, or type part of the name. Only registered names are in the records." />
          ) : (
            <ul className="grid gap-2 md:grid-cols-2">
              {hits.map((h) => (
                <HorseCard key={h.horse_id} href={`/horses/${encodeURIComponent(h.horse_id)}?name=${encodeURIComponent(h.name)}`} name={h.name}
                  details={horseLine(h.breed, h.foaled, h.color, h.sex)} />
              ))}
            </ul>
          )}
        </section>
      )}

      {!searching && (
        <section aria-labelledby="mine" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="mine">Your horses</h2>
            {mine.rows.length > 0 && <Link href="/profiles" className="inline-flex min-h-12 items-center">Add a horse from your farm page</Link>}
            <Link href="/horses/registry" className="inline-flex min-h-12 items-center">Registry services: register, transfer, name</Link>
          </div>
          {mine.state === "error" ? (
            <p role="alert" className="error-box">Your horses didn&rsquo;t load. Reload the page to try again.</p>
          ) : mine.rows.length === 0 ? (
            <EmptyState icon="horse" title="No horses of yours yet"
              body="Search a registered name above and open its page, or add a horse on your farm or business page.">
              <ButtonLink href="/profiles" variant="secondary" icon="farm">Go to your pages</ButtonLink>
            </EmptyState>
          ) : (
            <MyHorsesList rows={mine.rows.map((h) => ({ id: h.id, href: horseHref(h), name: h.name, callName: h.barn_name, past: h.sale_status === "sold",
              details: horseLine(h.breed, h.foal_year, [h.color, h.sex].filter(Boolean).join(" ")) }))} />
          )}
        </section>
      )}

      <PocketPanel />
    </div>
  );
}
