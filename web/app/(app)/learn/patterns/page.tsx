import type { Metadata } from "next";
import Link from "next/link";
import { ArenaSvg } from "@/components/learn/arena-svg";
import { LearnTabs, LoadFailed, NotOnYet } from "@/components/learn/parts";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listPatterns, type Pattern } from "@/lib/data/learn";
import { ARENAS, pathPoints } from "@/lib/learn/arena";

export const metadata: Metadata = { title: "Patterns and tests" };

function Tile({ p }: { p: Pattern }) {
  return (
    <li className="grid grid-cols-[88px_1fr] gap-3.5 rounded-[16px] border border-line bg-card p-3.5">
      <div className="rounded-[10px] bg-side p-1"><ArenaSvg kind={p.arena} points={pathPoints(p.arena, p.steps)} title="" className="h-[120px] w-full" /></div>
      <div className="grid content-start gap-1.5">
        <h3 className="text-[17px] leading-snug"><Link href={`/learn/patterns/${p.id}`} className="text-ink no-underline hover:underline">{p.title}</Link></h3>
        <p className="text-[14.5px] text-muted">{ARENAS.find((a) => a.kind === p.arena)?.label} · {p.steps.length} steps</p>
        <p className="flex flex-wrap gap-1.5">
          {p.sample && <Badge tone="sample">Sample we wrote</Badge>}
          {p.mine && <Badge tone="teal">{p.shared ? "Yours, shared" : "Yours"}</Badge>}
          {!p.sample && !p.mine && <Badge>Shared by a member</Badge>}
        </p>
      </div>
    </li>
  );
}

// Learn a dressage test, a western pattern or a course: build it, then practise it with the animated path and the caller.
export default async function PatternsPage() {
  const res = await listPatterns();
  const mine = res.rows.filter((p) => p.mine);
  const others = res.rows.filter((p) => !p.mine);
  return (
    <>
      <PageHeader title="Learn" sub="Learn a test, pattern or course by heart: watch the path, step through it, and hear each step called out."
        action={<ButtonLink href="/learn/patterns/new" variant="primary" icon="plus">New pattern</ButtonLink>} />
      <LearnTabs current="patterns" />
      <p className="mb-4 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]">
        Our samples are practice patterns we wrote. For an official dressage test or class pattern, use the association&apos;s own app or booklet (they need a licence to copy), then type the steps in here to practise.
      </p>
      {res.state === "missing" ? <NotOnYet what="Patterns" /> : res.state === "error" ? <LoadFailed what="Patterns" /> : (
        <>
          <section aria-labelledby="mine" className="mb-6">
            <h2 id="mine" className="mb-3 text-[19px]">Your patterns</h2>
            {mine.length === 0 ? (
              <EmptyState icon="flag" title="No patterns of your own yet" body="Type in the test or pattern you're learning, step by step, and practise it here." action={{ label: "Make a pattern", href: "/learn/patterns/new" }} />
            ) : <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{mine.map((p) => <Tile key={p.id} p={p} />)}</ul>}
          </section>
          {others.length > 0 && (
            <section aria-labelledby="others">
              <h2 id="others" className="mb-3 text-[19px]">Samples and shared patterns</h2>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{others.map((p) => <Tile key={p.id} p={p} />)}</ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
