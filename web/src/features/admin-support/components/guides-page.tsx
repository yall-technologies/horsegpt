import type { Metadata } from "next";
import Link from "next/link";
import { ErrorState, Icon, PageHeader } from "@core/ui";
import { areaWords } from "../domain/guide-blocks";
import { listGuides } from "../services/list-guides";

export const guidesMetadata: Metadata = { title: "Guides" };

/** Every guide, by who it is for (route: /support/guides). */
export async function GuidesPage() {
  const { rows, state } = await listGuides();
  const shown = rows.filter((g) => g.published);
  const areas = [...new Set(shown.map((g) => g.area))];
  return (
    <>
      <PageHeader title="Guides" sub="Short, step by step. Each one takes about a minute to read." />
      {state === "error" ? <ErrorState title="The guides didn't load" body="Reload the page to try again." />
        : shown.length === 0 && <p>No guides yet. <Link href="/help">Help</Link> has short answers to common questions.</p>}
      {areas.map((area) => (
        <section key={area} aria-labelledby={`guides-${area}`} className="mb-8 grid gap-2">
          <h2 id={`guides-${area}`}>{areaWords(area)}</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {shown.filter((g) => g.area === area).map((g) => (
              <li key={g.id}><Link href={`/support/guides/${g.slug}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-[17px] font-semibold text-ink no-underline hover:bg-side hover:text-ink">{g.title}<Icon name="chevronRight" className="ml-auto text-muted" /></Link></li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
