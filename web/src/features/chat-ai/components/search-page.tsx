import type { Metadata } from "next";
import Link from "next/link";
import { supabaseServer } from "@core/supabase/server";
import type { AppHorse } from "@features/uploads-documents/server";
import { findAppHorses } from "@features/uploads-documents/server";
import { horsePath } from "@features/uploads-documents/server";
import { searchEntities, type EntityHit } from "@/lib/data/entities";
import { entityHref } from "@/lib/entity-core";
import { countParts } from "@/lib/run-words";
import { findPeople, type FoundMember, type FoundPage } from "@/lib/data/profiles";
import { searchEvents, type EventHit } from "@/lib/data/events";
import { NAV } from "@features/app-shell";
import { noteEmptySearch } from "@core/data/note-empty-search";
import { EmptyState, ErrorState, Icon, PageHeader } from "@core/ui";

// One search box for the whole app (the search button in the top bar on every screen).
// Searches, as the signed-in member (row security decides what they see): screens in the menu, the member's own
// horses, every horse and person in HorseGPT's records, members and farm/business pages, and events.
const BARE_8 = 8;
const BARE_80 = 80;
export const searchMetadata: Metadata = { title: "Search" };

type Hit = { href: string; name: string; sub: string };

function Group({ title, hits, more }: { title: string; hits: Hit[]; more?: { href: string; label: string } }) {
  if (!hits.length) return null;
  return (
    <section aria-label={title} className="grid gap-1">
      <h2 className="px-1 text-[17px]">{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-[14px] border border-line bg-card">
        {hits.map((h) => (
          <li key={h.href + h.name}>
            <Link href={h.href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-soft">
              <span className="grid min-w-0 flex-1">
                <span className="truncate font-semibold">{h.name}</span>
                {h.sub && <span className="break-words text-[14.5px] text-muted">{h.sub}</span>}
              </span>
              <Icon name="chevronRight" size={18} className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      {more && <Link href={more.href} className="px-1 text-[15px] font-semibold text-teal-dark underline underline-offset-4">{more.label}</Link>}
    </section>
  );
}

const join = (...a: (string | number | null | undefined | false)[]) => a.filter((x) => x != null && x !== "" && x !== false).join(" · ");
const money = (n: number | null) => (n ? "$" + Math.round(n).toLocaleString("en-US") + " won" : null);
const kindName = (k: string) => (k === "person" ? "Person" : k.charAt(0).toUpperCase() + k.slice(1));

export async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, BARE_80);
  const ok = q.length >= 2;
  const lower = q.toLowerCase();
  const [mine, records, people, events] = ok
    ? await Promise.all([
        supabaseServer().then((sb) => findAppHorses(sb, q, BARE_8)).catch(() => null),
        searchEntities(q, "all", BARE_8).catch(() => null),
        findPeople(q).catch(() => null),
        searchEvents({ q, limit: 8 }).catch(() => null),
      ])
    : [[] as AppHorse[], null, null, null];

  const screens: Hit[] = ok
    ? NAV.filter((n) => n.label.toLowerCase().includes(lower)).slice(0, BARE_8).map((n) => ({ href: n.href, name: n.label, sub: "Screen" }))
    : [];
  const myHorses: Hit[] = (mine ?? []).map((h: AppHorse) => ({ href: horsePath(h), name: h.name, sub: join(h.barn_name && `"${h.barn_name}"`, h.breed, h.sex, h.foal_year) }));
  const recordHits: Hit[] = (records?.rows ?? []).map((e: EntityHit) => ({
    href: entityHref(e.kind, e.slug), name: e.name,
    sub: join(kindName(e.kind), e.detail, ...(e.results || e.both ? countParts(e.results, e.both) : []), money(e.money)),
  }));
  const members: FoundMember[] = people?.members.state === "ok" ? people.members.rows.filter((m) => m.handle).slice(0, BARE_8) : [];
  const pages: FoundPage[] = people?.pages.state === "ok" ? people.pages.rows.slice(0, BARE_8) : [];
  const peopleHits: Hit[] = [
    ...members.map((m) => ({ href: `/members/${m.handle}`, name: m.display_name, sub: "Member" })),
    ...pages.map((p) => ({ href: `/profiles/${p.slug}`, name: p.name, sub: "Page" })),
  ];
  const eventHits: Hit[] = (events?.rows ?? []).map((e: EventHit) => ({ href: `/events/${e.slug}`, name: e.name, sub: join(e.starts_on, [e.city, e.state].filter(Boolean).join(", ")) }));
  const total = screens.length + myHorses.length + recordHits.length + peopleHits.length + eventHits.length;
  // "Nothing found" is only true when every part of the search answered.
  const allAnswered = Boolean(mine) && records?.state === "ok" && people?.members.state === "ok" && people.pages.state === "ok" && events?.failed === false;
  if (ok && total === 0 && allAnswered) await noteEmptySearch("search", q);

  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <PageHeader title="Search" sub="Horses, people, farms, events and screens, all in one place." />
      <form role="search" action="/search" className="flex gap-2">
        <label htmlFor="search-q" className="sr-only">Search HorseGPT</label>
        <input id="search-q" name="q" type="search" defaultValue={q} autoFocus={!q} placeholder="A horse, a person, an event or a screen" className="input min-w-0 flex-1" maxLength={80} />
        <button className="btn btn-primary">Search</button>
      </form>
      {!ok && <p className="text-muted">Type at least 2 letters.</p>}
      {ok && total === 0 && !allAnswered && <ErrorState title="Part of the search didn't load" body="Try again in a minute. Nothing is lost." />}
      {ok && total === 0 && allAnswered && <EmptyState title={`Nothing found for "${q}"`} body="Check the spelling, or try part of the name." />}
      {ok && total > 0 && <p className="text-[15px] text-muted" role="status">{total} found for “{q}”</p>}
      <Group title="Screens" hits={screens} />
      <Group title="My horses" hits={myHorses} more={myHorses.length ? { href: "/horses", label: "All my horses" } : undefined} />
      <Group title="Horses and people in HorseGPT records" hits={recordHits} more={recordHits.length ? { href: `/horse?q=${encodeURIComponent(q)}`, label: "More horses and people" } : undefined} />
      <Group title="Members and pages" hits={peopleHits} more={peopleHits.length ? { href: `/people?q=${encodeURIComponent(q)}`, label: "More people" } : undefined} />
      <Group title="Events" hits={eventHits} more={eventHits.length ? { href: `/events?q=${encodeURIComponent(q)}`, label: "More events" } : undefined} />
    </div>
  );
}
