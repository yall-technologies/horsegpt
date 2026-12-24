import Link from "next/link";
import { Icon } from "@core/ui";
import { listGuides } from "../services/list-guides";

/** "How this works" on a screen: links to the guides written for it. Shows nothing when there are none. */
export async function GuideLink({ screen }: { screen: string }) {
  const { rows } = await listGuides({ screen });
  if (rows.length === 0) return null;
  return (
    <nav aria-label="Guides for this screen" className="flex flex-wrap items-center gap-x-4 text-[15px]">
      <span className="inline-flex items-center gap-2 text-muted"><Icon name="help" />How this works:</span>
      {rows.map((g) => <Link key={g.id} href={`/support/guides/${g.slug}`} className="inline-flex min-h-11 items-center font-semibold text-teal underline">{g.title}</Link>)}
    </nav>
  );
}
