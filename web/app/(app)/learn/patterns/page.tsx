import Link from "next/link";
import type { Metadata } from "next";
import { listPatterns } from "@/lib/data/learn";
import { DISCIPLINES, disciplineLabel, isDiscipline } from "@/lib/learn-core";
import { ButtonLink, EmptyState, Icon, PageHeader, cx } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { LearnTabs, NotOnYet, StatusBadge } from "@/components/learn/parts";
import { LearnIcon } from "@/components/learn/icons";

export const metadata: Metadata = { title: "Patterns and tests" };

export default async function PatternsPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const d = isDiscipline(sp.d) ? sp.d : null;
  const list = await listPatterns(d);
  return (
    <div className="mx-auto max-w-[880px]">
      <PageHeader title="Patterns and tests" sub="Learn a dressage test, reining pattern or barrel pattern one step at a time, read aloud."
        action={<ButtonLink href="/learn/new?kind=pattern" variant="primary" icon="plus" className="max-md:hidden">Add a pattern</ButtonLink>} />
      <LearnTabs current="patterns" />
      <p className="notice mb-4 text-[15px]">
        Official tests and patterns belong to the groups that publish them, so we link to them and never copy them.
        Write the steps in your own words, and keep your own copy of the official sheet here, private to you.
      </p>
      <ButtonLink href="/learn/new?kind=pattern" variant="primary" icon="plus" className="mb-4 w-full md:hidden">Add a pattern</ButtonLink>
      <nav aria-label="Disciplines" className="-mx-1 mb-4 overflow-x-auto pb-1">
        <ul className="flex min-w-max gap-2 px-1">
          <li><Pill href="/learn/patterns" on={!d}>All</Pill></li>
          {DISCIPLINES.map(([k, l]) => <li key={k}><Pill href={`/learn/patterns?d=${k}`} on={d === k}>{l}</Pill></li>)}
        </ul>
      </nav>
      {list.state === "missing" ? <NotOnYet what="The pattern library" />
        : list.state === "error" ? <LoadFailed what="patterns" href="/learn/patterns" />
        : list.rows.length === 0 ? (
          <EmptyState title={d ? `No ${disciplineLabel(d).toLowerCase()} patterns yet` : "No patterns yet"}
            body="Add the test or pattern you're learning. Practise mode reads each step aloud with big buttons."
            action={{ label: "Add a pattern", href: "/learn/new?kind=pattern" }} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {list.rows.map((p) => (
              <li key={p.id}>
                <Link href={`/learn/patterns/${p.id}`} className="grid h-full gap-2 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                  <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-muted">
                    <LearnIcon name="steps" size={18} className="text-teal" />{disciplineLabel(p.discipline)}{p.organization ? ` · ${p.organization}` : ""}
                    {p.status !== "published" && <StatusBadge status={p.status} />}
                  </span>
                  <span className="text-[17px] font-bold long-text">{p.title}</span>
                  <span className="mt-auto flex flex-wrap gap-x-3 text-[14px] text-muted">
                    <span>{p.step_count} step{p.step_count === 1 ? "" : "s"}</span>
                    {p.mine && p.has_file && <span className="inline-flex items-center gap-1"><Icon name="lock" size={14} />Your copy saved</span>}
                    <span>by {p.mine ? "you" : p.author_name}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}

function Pill({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold no-underline",
        on ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
      {children}
    </Link>
  );
}
