import type { Metadata } from "next";
import Link from "next/link";
import { findPeople, type FoundMember, type FoundPage } from "@/lib/data/profiles";
import { listFollowSuggestions } from "@/lib/data/follow-suggestions";
import { FollowSuggestions } from "@/components/people/follow-suggestions";
import { initials } from "@/lib/social-core";
import { Avatar, EmptyState, Icon, PageHeader } from "@core/ui";
import { noteEmptySearch } from "@core/data/note-empty-search";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Find people" };

const KIND: Record<string, string> = { farm: "Farm", business: "Business", ranch: "Ranch", trainer: "Trainer", club: "Club" };

function Row({ href, name, sub }: { href: string; name: string; sub: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
        <Avatar initials={initials(name)} size={44} />
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
          <span className="truncate font-semibold">{name}</span>
          <span className="truncate text-[14.5px] text-muted">{sub}</span>
        </span>
        <Icon name="chevronRight" size={18} className="text-muted" />
      </Link>
    </li>
  );
}

const place = (a: string | null, b: string | null) => [a, b].filter(Boolean).join(", ");

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const res = q.length >= 2 ? await findPeople(q) : null;
  const suggested = res ? [] : (await listFollowSuggestions()).rows;
  const members: FoundMember[] = res?.members.state === "ok" ? res.members.rows.filter((m) => m.handle) : [];
  const pages: FoundPage[] = res?.pages.state === "ok" ? res.pages.rows : [];
  const failed = res && res.members.state === "error" && res.pages.state === "error";
  if (res?.members.state === "ok" && res.pages.state === "ok" && members.length + pages.length === 0) await noteEmptySearch("people", q);
  const off = res && res.members.state === "missing" && res.pages.state === "missing";
  return (
    <div className="mx-auto grid max-w-[680px] grid-cols-[minmax(0,1fr)] gap-1">
      <PageHeader title="Find people" sub="Search members, farms and businesses by name, then follow them." />
      <form role="search" action="/people" className="mb-3 flex gap-2">
        <label htmlFor="people-q" className="sr-only">Name to search</label>
        <input id="people-q" name="q" defaultValue={q} placeholder="Name, farm or business" autoComplete="off"
          className="min-h-12 min-w-0 flex-1 rounded-[12px] border border-line bg-card px-4 text-[16px]" />
        <button className="min-h-12 rounded-[12px] bg-ink px-5 font-semibold text-white">Search</button>
      </form>
      {!res && suggested.length > 0 ? (
        <FollowSuggestions list={suggested} back="/people" />
      ) : !res ? (
        <EmptyState icon="user" title="Type at least 2 letters" body="Young riders show up only to people they're already connected with." />
      ) : failed ? (
        <LoadFailed what="search" href={`/people?q=${encodeURIComponent(q)}`} />
      ) : off ? (
        <EmptyState icon="user" title="Search isn't switched on yet" body="Nothing to do now." />
      ) : members.length + pages.length === 0 ? (
        <EmptyState icon="user" title={`No one found for "${q}"`} body="Try a first or last name, or part of a farm name." />
      ) : (
        <>
          {members.length > 0 && (
            <section aria-labelledby="h-members" className="mb-4">
              <h2 id="h-members" className="mb-2 text-[17px]">Members</h2>
              <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
                {members.map((m) => (
                  <Row key={m.user_id} href={`/members/${m.handle}`} name={m.display_name}
                    sub={[place(m.city, m.residence_state) || "Member"].join(" · ")} />
                ))}
              </ul>
            </section>
          )}
          {pages.length > 0 && (
            <section aria-labelledby="h-pages">
              <h2 id="h-pages" className="mb-2 text-[17px]">Farms and businesses</h2>
              <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
                {pages.map((p) => (
                  <Row key={p.id} href={`/profiles/${p.slug}`} name={p.name}
                    sub={[KIND[p.kind] ?? "Page", place(p.city, p.state)].filter(Boolean).join(" · ")} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
