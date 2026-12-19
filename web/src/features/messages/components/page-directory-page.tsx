import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, buttonClass } from "@core/ui";
import { pagePlusReads } from "../services/page-plus-reads";

export const pageDirectoryMetadata: Metadata = { title: "Pages with updates" };

const SEARCH_MAX = 80;
const KINDS = [["", "All"], ["farm", "Farms"], ["business", "Businesses"], ["trainer", "Trainers"], ["rider", "Riders"], ["event", "Events"],
  ["producer", "Producers"], ["organization", "Organizations"], ["person", "People"]] as const;

// BL-35: find pages that send updates, most followed first, by kind or name. Size comes from the admin panel.
export async function PageDirectoryPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const sp = await searchParams;
  const kind = KINDS.some(([k]) => k === sp.kind) && sp.kind ? sp.kind : null;
  const q = (sp.q ?? "").slice(0, SEARCH_MAX);
  const { directory } = await pagePlusReads({ directory: { kind, q: q || null } });
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <h1 className="text-[24px]">Pages with updates</h1>
      <form className="flex flex-wrap items-end gap-2" role="search">
        <label className="grid flex-1 gap-1 font-semibold">Name<input name="q" defaultValue={q} className="input font-normal" /></label>
        <label className="grid gap-1 font-semibold">Kind
          <select name="kind" defaultValue={kind ?? ""} className="input min-h-12 w-auto font-normal">{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <button type="submit" className={buttonClass("secondary", "md", "min-h-12")}>Search</button>
      </form>
      {directory === null ? <EmptyState icon="envelope" title="Page list is off" body="Check back later." />
        : directory.length === 0 ? <EmptyState icon="search" title="No pages found" body="Try another name or kind." /> : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Pages">
          {directory.map((d) => (
            <li key={d.page_id}>
              <Link href={d.following || !d.slug ? `/messages/p/${d.page_id}` : `/profiles/${d.slug}`} className="flex min-h-[60px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
                <span className="min-w-0 flex-1 truncate font-semibold">{d.name}</span>
                <span className="text-[14px] text-muted"><span className="num">{d.followers}</span> followers{d.following && " · Following"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
