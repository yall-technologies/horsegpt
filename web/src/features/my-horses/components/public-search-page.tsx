import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui";
import { publicSearch } from "../services/public-search";
import { WHO_MAX } from "../domain/access-words";

export const publicSearchMetadata: Metadata = { title: "Find a horse" };

// /horse/find: search horses whose owners left them Public (names only; each card shows what its owner allows).
export async function PublicSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = String((await searchParams).q ?? "").trim().slice(0, WHO_MAX);
  const hits = q.length >= 2 ? await publicSearch(q) : [];
  return (
    <main className="mx-auto grid max-w-[640px] gap-4 p-4">
      <h1 className="text-[26px]">Find a horse</h1>
      <form role="search" className="flex gap-2">
        <label htmlFor="horse-q" className="sr-only">Horse name</label>
        <input id="horse-q" name="q" type="search" defaultValue={q} minLength={2} maxLength={WHO_MAX} placeholder="Horse name" className="input min-h-12 flex-1" />
        <button type="submit" className="btn btn-primary min-h-12">Search</button>
      </form>
      {q.length >= 2 && hits.length === 0 && <EmptyState icon="horse" title="No public horse by that name" body="Try fewer letters, or the barn name." />}
      {hits.length > 0 && (
        <ul aria-label="Horses found" className="grid divide-y divide-line rounded-[16px] border border-line bg-card">
          {hits.map((h) => (
            <li key={h.id}><Link href={`/horse/m/${h.id}`} className="flex min-h-14 flex-col justify-center px-4 py-2 text-ink no-underline hover:bg-soft">
              <span className="font-semibold">{h.name}{h.barn_name ? ` (${h.barn_name})` : ""}</span>
              <span className="text-[14px] text-muted">{[h.breed, h.sex, h.foal_year].filter(Boolean).join(" · ") || "Details kept private"}</span>
            </Link></li>
          ))}
        </ul>
      )}
    </main>
  );
}
