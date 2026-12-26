import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { videoSwitches } from "../data/rules";
import { listArenas } from "../data/runs";
import { parseFilters, type Address } from "../domain/run-filter";

export const arenasMetadata: Metadata = { title: "Arenas" };

const SHOWN = 100;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Arenas where runs were filmed, with a search. */
export async function ArenasPage({ searchParams }: { searchParams: Promise<Address> }) {
  const [switches, address] = await Promise.all([videoSwitches(), searchParams]);
  if (!switches.boards) notFound();
  const { q } = parseFilters(address);
  const arenas = await listArenas(q || null, SHOWN);
  const add = switches.record ? { label: "Film or add a run", href: "/video/record" } : { label: "Add a run", href: "/video/run-clock" };
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video" className="inline-flex min-h-11 items-center">Video and photo AI</Link></p>
      <PageHeader title="Arenas" sub="Where runs were filmed." />
      <form key={q} method="get" action="/video/arenas" role="search" className="mb-5 flex max-w-[640px] flex-wrap items-end gap-3">
        <Field label="Search arenas" htmlFor="ar-q" className="min-w-0 flex-1 basis-56"><TextInput id="ar-q" name="q" type="search" defaultValue={q} maxLength={80} placeholder="Arena name or town" /></Field>
        <Button type="submit" variant="primary">Search</Button>
      </form>
      {arenas.failed ? (
        <ErrorState title="The arenas didn't load" body="It may be a weak signal. Reload the page to try again." />
      ) : arenas.rows.length === 0 ? (
        q ? <EmptyState icon="search" title="No arena by that name" body="Try part of the name or the town." action={{ label: "Show all arenas", href: "/video/arenas" }} />
          : <EmptyState icon="pin" title="No arenas yet" body="Add the arena name when you save a run and it will show here." action={add} />
      ) : (
        <ul className="grid gap-2">
          {arenas.rows.map((a) => (
            <li key={a.arena_key}>
              <Link href={`/video/arenas/${encodeURIComponent(a.arena_key)}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                <Icon name="pin" className="shrink-0 text-teal" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold long-text">{a.arena}</span>
                  <span className="block text-[14px] text-muted long-text">{a.place ? `${a.place} · ` : ""}{count(a.runs, "run")} · {count(a.horses, "horse")} · last run {longDate(a.last_on)}</span>
                </span>
                <Icon name="chevronRight" className="shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
