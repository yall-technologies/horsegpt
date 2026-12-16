import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/tools/back-link";
import { DesignRow } from "@/components/tools/design-row";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { listDesigns } from "@/lib/data/tools";
import { PRESETS } from "@/lib/tools/arena";

export const metadata: Metadata = { title: "Arena and course designer" };

export default async function ArenaList() {
  const designs = await listDesigns();
  return (
    <>
      <BackLink />
      <PageHeader title="Arena and course designer" sub="Lay out barrels, poles, jumps and letters, measure between them, then save or print." />
      <div className="grid gap-7">
        <section aria-labelledby="start">
          <h2 id="start" className="mb-3">Start a new design</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {PRESETS.map((p) => (
              <li key={p.key}>
                <Link href={`/tools/arena/new?preset=${p.key}`} className="grid h-full gap-0.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                  <span className="font-bold">{p.title}</span><span className="text-[15px] text-muted">{p.about}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="saved">
          <h2 id="saved" className="mb-3">Your saved designs</h2>
          {designs.failed && designs.rows.length === 0 ? <ErrorState title="Your designs didn't load." body="Reload the page to try again." />
            : designs.rows.length === 0 ? <EmptyState icon="areas" title="No saved designs yet" body="Pick a starting point above. Save it and it shows up here to open again." />
            : <ul className="grid gap-2" data-testid="design-list">{designs.rows.map((d) => <DesignRow key={d.id} d={{ id: d.id, title: d.title, items: d.items.length, updatedAt: d.updatedAt }} />)}</ul>}
        </section>
      </div>
    </>
  );
}
