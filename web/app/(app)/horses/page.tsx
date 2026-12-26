import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { normName } from "@/lib/entity-core";
import { searchHorses, getFoals, RegistryUnavailable, REGISTRY_SOURCE, type HorseHit, type Foal } from "@/lib/registry";
import { getMyHorses, horseHref } from "@/lib/data/horses";
import { HorseCard, horseLine, titleCase } from "@/components/horses/horse-card";
import { MyHorsesList } from "@/components/horses/my-horses-list";
import { ButtonLink, EmptyState, Icon, PageHeader } from "@core/ui";
import { coverPaths, photoLinks } from "@/lib/data/horse-photos";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { SaveSearchButton, SavedSearches, lifeWords } from "@features/my-horses";
import { Birthdays, findRules, loadBirthdays, loadLists, loadLives, weekRules } from "@features/my-horses/server";

export const metadata: Metadata = { title: "Horses" };

export default async function HorsesPage({ searchParams }: { searchParams: Promise<{ q?: string; foals?: string }> }) {
  const { q = "", foals } = await searchParams;
  const query = q.trim();
  const me = (await getMe())!;
  let hits: HorseHit[] = [];
  let foalRows: Foal[] = [];
  let problem: string | null = null;
  const [{ lists, failed: listsFailed }, { searchOn }, week] = await Promise.all([loadLists(), findRules(), weekRules()]);
  if (searchOn) try {
    if (foals) foalRows = await getFoals(foals);
    else if (query.length >= 2) hits = await searchHorses(query);
  } catch (e) {
    problem = e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now.";
  }
  const mine = await getMyHorses();
  const covers = await coverPaths(mine.rows.map((h) => h.id));
  const photoOf = (h: (typeof mine.rows)[number]) => covers.get(h.id) ?? h.photo_path ?? null;
  const photos = await photoLinks(mine.rows.map(photoOf));
  const [lives, today] = await Promise.all([loadLives(mine.rows.map((h) => h.id)), getTz().then(todayIn)]);
  const isPast = (h: (typeof mine.rows)[number]) => h.sale_status === "sold" || lives.get(h.id)?.status === "died";
  const words = (h: (typeof mine.rows)[number]) => { const l = lives.get(h.id); return l ? lifeWords(l, h.foal_year) : null; };
  const birthdays = await loadBirthdays(mine.rows.filter((h) => !isPast(h)), today);
  const searching = Boolean(foals) || query.length >= 2;
  // 2.106: searching used to look only in the registry and hid your own horses. Your horses that match (registered or
  // barn name) now come first, so "Bear" finds SAMPLE NOBLE GROVE.
  const want = normName(query);
  const myHits = searching && !foals && want && mine.state !== "error"
    ? mine.rows.filter((h) => [h.name, h.barn_name].some((n) => n && normName(n).includes(want))) : [];

  return (
    <div className="mx-auto grid max-w-[960px] gap-6 bg-main text-ink">
      <PageHeader title="Horses" sub="Look up any registered horse and its pedigree, or open one of yours." />

      {searchOn && <form role="search" aria-label="Horse registry" className="grid gap-2">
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
      </form>}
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

      {searchOn && !problem && !foals && query.length >= 2 && (
        <section aria-labelledby="results" className="grid gap-3">
          <h2 id="results">{hits.length === 0 ? "No matches" : `${hits.length} ${hits.length === 1 ? "match" : "matches"} for “${query}”`}</h2>
          {lists.some((l) => l.find?.toLowerCase() === query.toLowerCase()) ? <p className="text-muted">You saved this search.</p> : <SaveSearchButton find={query} />}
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
            <ButtonLink href="/horses/new" variant="primary" icon="plus">Add a horse</ButtonLink>
          </div>
          <div className="flex flex-wrap gap-x-5">
            <Link href="/horses/manage" className="inline-flex min-h-12 items-center">Group and move horses</Link>
            <Link href="/horses/new/many" className="inline-flex min-h-12 items-center">Add many horses</Link>
            <Link href="/horses/names" className="inline-flex min-h-12 items-center">Check a horse name</Link>
            <Link href="/horses/compare" className="inline-flex min-h-12 items-center">Compare horses</Link>
            <Link href="/horses/following" className="inline-flex min-h-12 items-center">Horses you follow</Link>
            <Link href="/horses/missing" className="inline-flex min-h-12 items-center">Missing and stolen horses</Link>
            <Link href="/horses/registry" className="inline-flex min-h-12 items-center">Registry services: register, transfer, name</Link>
          </div>
          {searchOn && <SavedSearches searches={lists.filter((l) => l.kind === "search")} />}
          {listsFailed && <p role="alert" className="error-box">Your stars and groups didn&rsquo;t load. Reload the page to see them.</p>}
          {week.on && <Link href="/horses/week" className="flex min-h-12 items-center rounded-[16px] border border-line bg-card px-4 font-semibold">Your horses this week</Link>}
          <Birthdays birthdays={birthdays} today={today} />
          {mine.state === "error" ? (
            <p role="alert" className="error-box">Your horses didn&rsquo;t load. Reload the page to try again.</p>
          ) : mine.rows.length === 0 ? (
            <EmptyState icon="horse" title="No horses of yours yet"
              body="Search a registered name above and open its page, or add a horse yourself. Only its name is needed.">
              <ButtonLink href="/horses/new" variant="secondary" icon="plus">Add your first horse</ButtonLink>
            </EmptyState>
          ) : (
            <MyHorsesList starred={lists.find((l) => l.kind === "stars")?.animals ?? []} groups={lists.filter((l) => l.kind === "group")} rows={mine.rows.map((h) => ({ id: h.id, href: horseHref(h), name: h.name, callName: h.barn_name, past: isPast(h), photo: photos.get(photoOf(h) ?? "") ?? null,
              details: horseLine(h.breed, h.foal_year, [h.color, h.sex].filter(Boolean).join(" "), words(h)) }))} />
          )}
        </section>
      )}
    </div>
  );
}
