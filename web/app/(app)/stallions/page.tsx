import type { Metadata } from "next";
import Link from "next/link";
import { listPrograms, stallionDirectory, PAGE_SIZE } from "@/lib/data/stallions";
import { stallionHref } from "@/lib/incentives";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { directoryHref, isFiltered, membersOnly, readDirectoryQuery } from "@features/breeding-stallions";
import { PublicDirectoryFilters } from "@features/breeding-stallions/server";
import { myHorses, isMareLike } from "@/lib/data/breeding";
import { Pager, StallionCardLink } from "@/components/stallions/bits";

export const metadata: Metadata = { title: "Stallions" };

// Find a stallion: members' stallions standing at stud plus every stallion enrolled in an incentive program.
export default async function StallionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = readDirectoryQuery(await searchParams);
  const [r, progs] = await Promise.all([stallionDirectory(f), listPrograms()]);
  // ?mare=Dobe: the list is for her. Each stallion gets a "Plan this cross" link that opens both pedigrees side by side.
  const mareName = f.mare;
  const mares = mareName ? await myHorses() : null;
  const ownMare = mareName ? mares?.rows.find((h) => isMareLike(h) && h.name.trim().toLowerCase() === mareName.toLowerCase()) ?? null : null;
  const planHref = (stallion: string) => `/breeding/plan?${new URLSearchParams({ ...(ownMare ? { m: `a:${ownMare.id}` } : {}), mn: mareName, sn: stallion })}`;
  const filtered = isFiltered(f);
  const cardItem = (c: (typeof r.cards)[number]) => {
    const id = c.member?.animal_id;
    const twin = r.cards.filter((x) => x.name === c.name).length > 1;
    return <li key={c.key} className="grid min-w-0 content-start gap-1.5">
      <StallionCardLink c={c} photo={c.member?.photo ? r.photos.get(c.member.photo) : undefined} href={twin && id ? `${stallionHref(c.name)}?id=${id}` : undefined} />
      {mareName && <Link href={planHref(c.name)} className={buttonClass("secondary", "md", "min-h-12 w-full")}><Icon name="heart" size={20} />Plan this cross with {mareName}</Link>}
    </li>;
  };
  const from = (f.page - 1) * PAGE_SIZE + 1;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-4">
      <PageHeader title="Stallions" sub="Stallions standing with members, and every stallion enrolled in an incentive program. Open one for programs, fees and offspring sale prices." />

      {mareName && (
        <p role="status" className="rounded-[12px] border border-line bg-side px-3.5 py-3">
          Finding a stallion for <span className="font-semibold">{mareName}</span>{ownMare ? "" : " (she isn't in My horses yet, so her pedigree is looked up by name)"}.
          The list isn&apos;t ranked: tap <span className="font-semibold">Plan this cross</span> on any stallion to see shared ancestors and the foal&apos;s inbreeding.
        </p>
      )}
      {r.state !== "missing" && <PublicDirectoryFilters f={f} programs={progs.rows} />}
      {(filtered || f.sort !== "name") && <p className="-mt-1 text-[15px]"><Link href={mareName ? `/stallions?mare=${encodeURIComponent(mareName)}` : "/stallions"} className="inline-flex min-h-12 items-center">Clear filters</Link></p>}
      {membersOnly(f) && <p className="-mt-2 text-[15px] text-muted">Breeding method, state, breed, fee and taking bookings only cover stallions standing with members, so registry-only stallions are hidden.</p>}
      {!membersOnly(f) && f.sort !== "name" && <p className="-mt-2 text-[15px] text-muted">This order covers stallions standing with members, who show first. The others follow.</p>}

      {r.picks.length > 0 && (
        <section aria-labelledby="st-day" className="grid gap-2">
          <h2 id="st-day" className="text-[17px]">Stallions of the day</h2>
          <p className="text-[15px] text-muted">A different few each day. Nobody pays to be here.</p>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2">{r.picks.map(cardItem)}</ul>
        </section>
      )}

      {r.state === "error" && !r.cards.length ? (
        <ErrorState title="Stallions can't be read right now" body={<>Nothing is lost. Try again in a minute. </>} />
      ) : r.state === "missing" ? (
        <EmptyState icon="horse" title="The stallion directory isn't switched on yet" body="It fills in from members' stallions standing at stud and the incentive programs' stallion lists." action={{ label: "Back to Breeding", href: "/breeding" }} />
      ) : !r.cards.length ? (
        <EmptyState icon="search" title={filtered ? "No stallions match these filters" : "No stallions yet"}
          body={filtered ? "Check the spelling of the registered name, or clear a filter." : "Members' stallions show here once they stand a stallion at stud."}
          action={filtered ? { label: "Clear filters", href: "/stallions" } : { label: "Back to Breeding", href: "/breeding" }} />
      ) : (
        <section aria-labelledby="st-list" className="grid gap-3">
          <h2 id="st-list" className="text-[17px]">
            {r.pages > 1 ? `Showing ${from}–${from + r.cards.length - 1} of about ${r.total} stallions` : `${r.cards.length} ${r.cards.length === 1 ? "stallion" : "stallions"}`}
          </h2>
          {r.state === "error" || r.registryState === "error" || r.memberState === "error" ? (
            <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-3.5 py-2.5 text-[15px]">
              Some stallions couldn&apos;t be read just now, so this list may be short. Try again in a minute.
            </p>
          ) : null}
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2">{r.cards.map(cardItem)}</ul>
          <Pager page={f.page} pages={r.pages} href={(p) => directoryHref(f, p)} />
          <p className="text-[15px] text-muted">
            Program enrollment comes from each program&apos;s published stallion lists; open a stallion for the source of each year.
            Fees and methods are set by the member who stands him. <Link href="/incentives/check">Check if your horse is eligible</Link>.
          </p>
        </section>
      )}
    </div>
  );
}
