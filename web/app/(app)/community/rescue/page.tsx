import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHeader, Tabs } from "@core/ui";
import { FilterBar, LoadFailed, NotOnYet, PhotoBox, Saved, STATUS_BADGE } from "@/components/community/view";
import { SEXES, isState, place, sexLabel } from "@/lib/community";
import { US_STATES } from "@core/config/states";
import { listListings, photoUrls, type ListingFilters } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Rescue and rehoming" };

type SP = { show?: string; kind?: string; state?: string; sex?: string; deleted?: string };

// Horses that need a new home: adoptable horses from rescue pages, and private rehoming from owners.
export default async function RescuePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const show = sp.show === "all" || sp.show === "mine" ? sp.show : "available";
  const f: ListingFilters = {
    show, kind: sp.kind === "adoption" || sp.kind === "rehoming" ? sp.kind : undefined,
    state: isState(sp.state ?? "") ? sp.state : undefined, sex: SEXES.some(([s]) => s === sp.sex) ? sp.sex : undefined,
  };
  const list = await listListings(f);
  const photos = await photoUrls(list.rows.map((l) => l.photo_path));
  const filtered = Boolean(f.kind || f.state || f.sex);
  return (
    <>
      <PageHeader title="Rescue and rehoming" sub="Horses looking for a new home, from rescues and from owners. Ask about one, or list yours."
        action={<ButtonLink href="/community/rescue/new" variant="primary" icon="plus">List a horse</ButtonLink>} />
      <p className="mb-2 flex flex-wrap gap-x-5">
        <Link href="/rescue/office" className="inline-flex min-h-12 items-center font-semibold">Run a rescue</Link>
        <Link href="/rescue/retired" className="inline-flex min-h-12 items-center font-semibold">Retired horses</Link>
        <Link href="/rescue/help" className="inline-flex min-h-12 items-center font-semibold">Get help with a horse</Link>
      </p>
      <Saved show={sp.deleted === "1"}>Listing removed.</Saved>
      <Tabs label="Listings" current={show} items={[
        { key: "available", label: "Looking for a home", href: "/community/rescue" },
        { key: "all", label: "Including adopted", href: "/community/rescue?show=all" },
        { key: "mine", label: "Your listings", href: "/community/rescue?show=mine" },
      ]} />
      {show !== "mine" && (
        <FilterBar action="/community/rescue" label="Filter horses">
          {show === "all" && <input type="hidden" name="show" value="all" />}
          <div className="field"><label htmlFor="rf-kind">From</label>
            <select id="rf-kind" name="kind" defaultValue={f.kind ?? ""} className="input"><option value="">Rescues and owners</option><option value="adoption">Rescues (adoption)</option><option value="rehoming">Owners (rehoming)</option></select></div>
          <div className="field"><label htmlFor="rf-sex">Sex</label>
            <select id="rf-sex" name="sex" defaultValue={f.sex ?? ""} className="input"><option value="">Any</option>{SEXES.filter(([s]) => s !== "unknown").map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="rf-state">State</label>
            <select id="rf-state" name="state" defaultValue={f.state ?? ""} className="input"><option value="">Anywhere</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
        </FilterBar>
      )}
      {list.state === "missing" ? <NotOnYet what="Rescue listings" icon="horse" /> : list.state === "error" ? <LoadFailed what="Listings" href="/community/rescue" /> : list.rows.length === 0 ? (
        show === "mine" ? <EmptyState icon="horse" title="You haven't listed a horse" body="Need to find a horse a new home? List it here. Rescues can list adoptable horses from their page." action={{ label: "List a horse", href: "/community/rescue/new" }} />
          : <EmptyState icon="horse" title={filtered ? "No horses match" : "No horses listed right now"} body={filtered ? "Try fewer filters." : "When rescues and owners list horses, they show here."} action={filtered ? { label: "Clear filters", href: "/community/rescue" } : undefined} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Horses">
          {list.rows.map((l) => {
            const [tone, label] = STATUS_BADGE[l.status];
            return (
              <li key={l.id} className="overflow-hidden rounded-[16px] border border-line bg-card">
                <PhotoBox url={l.photo_path ? photos.get(l.photo_path) : null} alt="" className="h-44 w-full" />
                <div className="grid gap-1.5 p-4">
                  <h2 className="text-[18px]"><Link href={`/community/rescue/${l.id}`} className="text-ink no-underline hover:underline">{l.horse_name}</Link></h2>
                  <p className="text-[15px] text-muted">{[l.breed, sexLabel(l.sex) && l.sex !== "unknown" ? sexLabel(l.sex) : null, l.age_years != null ? `${l.age_years} yrs` : null, place(l.city, l.state)].filter(Boolean).join(" · ")}</p>
                  <p className="flex flex-wrap gap-1.5 pt-1">
                    <Badge tone={tone}>{label}</Badge>
                    <Badge>{l.kind === "adoption" ? `Rescue: ${l.profile?.name ?? "rescue page"}` : "Owner rehoming"}</Badge>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
