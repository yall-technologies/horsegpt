import Link from "next/link";
import { appSettings } from "../services/app-settings";
import { pageGaps, type Gap, type PageFacts } from "../domain/page-gaps";

/** For owners and editors: what is still missing on this horse's page, each with the place to add it. Admin can switch it off. */
export async function PageGuide({ facts, hrefs }: { facts: PageFacts; hrefs: Record<Gap["to"], string> }) {
  const gaps = pageGaps(facts);
  if (!gaps.length || (await appSettings()).text("horse_page_guide_on", "true") !== "true") return null;
  return (
    <details className="rounded-[14px] border border-line bg-side" data-testid="page-guide">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Finish this page</summary>
      <ul className="grid gap-x-5 px-4 pb-3 sm:grid-cols-2">
        {gaps.map((g) => <li key={g.key}><Link href={hrefs[g.to]} className="inline-flex min-h-12 items-center">{g.words}</Link></li>)}
      </ul>
    </details>
  );
}
