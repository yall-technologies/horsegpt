import Link from "next/link";
import { EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, SectionTitle } from "@/components/learn/parts";
import { searchLearn } from "../data/together";
import { groupFound } from "../domain/together";
import { LearnSearchBox } from "./learn-search-box";

const SEARCH_MAX = 200;

export async function SearchLearnPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, SEARCH_MAX);
  const found = q.length >= 2 ? await searchLearn(q) : null;
  const groups = groupFound(found?.rows ?? []);
  const none = found?.state === "ok" && groups.length === 0;
  const word = encodeURIComponent(q);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div><BackLink href="/learn" label="Learn" /><PageHeader title="Search" /></div>
      <LearnSearchBox key={q} q={q} variant={none ? "secondary" : "primary"} />
      {found?.state === "missing" ? <NotOnYet what="Search" />
        : found?.state === "error" ? <LoadFailed what="the results" href={`/learn/search?q=${word}`} />
        : none ? <EmptyState title="Nothing in Learn matched" body="Try other words, or ask HorseGPT in chat." action={{ label: "Ask in chat", href: `/chat?q=${word}` }} />
        : groups.map((g) => (
          <section key={g.kind} aria-labelledby={`found-${g.kind}`}>
            <SectionTitle><span id={`found-${g.kind}`}>{g.label}</span></SectionTitle>
            <ul className="grid gap-3">
              {g.rows.map((r, i) => (
                <li key={`${r.link}-${i}`}>
                  <Link href={r.link} className="grid min-h-11 gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="font-bold long-text">{r.title}</span>
                    {r.about && <span className="line-clamp-3 text-[15px] text-muted long-text">{r.about}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      <Link href={q ? `/rules?q=${word}` : "/rules"} className="inline-flex min-h-12 items-center justify-self-start font-semibold">Search the rulebooks too</Link>
    </div>
  );
}
