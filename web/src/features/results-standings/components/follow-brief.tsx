import Link from "next/link";
import type { BriefLine } from "../domain/news";
import { ReadAloud } from "./read-aloud";

/** The latest from everyone I follow in one list, which can be read out loud. */
export function FollowBrief({ lines, days }: { lines: BriefLine[]; days: number }) {
  if (!lines.length) return null;
  return (
    <section aria-labelledby="brief-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5" data-testid="brief">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="brief-h" className="text-[19px]"><span>Latest from everyone you follow</span> <span className="block text-[15px] font-normal text-muted"><span>Days looked back:</span> <span className="num">{days}</span></span></h2>
        <ReadAloud words={lines.map((l) => `${l.name}. ${l.words.replaceAll(" · ", ", ")}.`).join(" ")} />
      </div>
      <ul className="divide-y divide-line">{lines.map((l, i) => <li key={i} className="py-1"><Link href={l.href} className="grid min-h-12 content-center text-ink no-underline"><strong className="long-text">{l.name}</strong><span className="text-[15.5px] underline long-text">{l.words}</span></Link></li>)}</ul>
    </section>
  );
}
