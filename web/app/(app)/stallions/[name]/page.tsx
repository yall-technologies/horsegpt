import type { Metadata } from "next";
import { getStallion } from "@/lib/data/stallions";
import { nameKey } from "@/lib/incentives";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { BackLink } from "@/components/stallions/bits";
import {
  OffspringSection, PublicStallionChoices, PublicStallionInFoal, PublicStallionMember, PublicStallionMore, PublicStallionPrograms, PublicStallionSales,
} from "@features/breeding-stallions/server";

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  return { title: nameKey(decodeURIComponent(name)).slice(0, 60) || "Stallion" };
}

// One stallion: a member's stud page and offspring, incentive programs by year, mares sold in foal to him, offspring sale prices.
export default async function StallionPage({ params, searchParams }: { params: Promise<{ name: string }>; searchParams: Promise<{ id?: string; before?: string }> }) {
  const { name: raw } = await params;
  const { id, before } = await searchParams;
  const s = await getStallion(decodeURIComponent(raw));
  const states = [s.memberState, s.programsState, s.inFoalState, s.statsState];
  if (!s.name) return <EmptyState className="mt-4" icon="horse" title="No stallion here" action={{ label: "Find a stallion", href: "/stallions" }} />;
  if (states.every((x) => x === "error")) {
    return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4"><BackLink href="/stallions">Stallions</BackLink><ErrorState title="This stallion page didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  }
  if (states.every((x) => x === "missing")) {
    return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4"><BackLink href="/stallions">Stallions</BackLink>
      <EmptyState icon="horse" title="Stallion pages aren't switched on yet" body="They fill in from the incentive programs' stallion lists and public sale results." action={{ label: "See incentive programs", href: "/incentives" }} /></div>;
  }
  const twins = s.members.length > 1;
  const m = twins ? s.members.find((x) => x.animal_id === id) : s.members[0];
  const nothing = !s.members.length && !s.programs.length && !s.inFoal.length && !s.stats.some((x) => x.sold);
  const years = s.programs.map((p) => p.year).sort();
  const count = new Set(s.programs.map((p) => p.program)).size;
  const sub = [
    count ? `${count} incentive ${count === 1 ? "program" : "programs"}` : null,
    years.length ? `${years[0]}–${years.at(-1)}` : null,
    s.members.length ? "Standing with a member" : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-5">
      <BackLink href="/stallions">Stallions</BackLink>
      <PageHeader title={s.name} sub={sub || "Stallion"} />
      {s.memberState === "error" && <ErrorState title="His stud details can't be read right now" body="Try again in a minute." />}
      {!s.members.length && s.memberState !== "error" && (
        <ButtonLink href={`/breeding/new?stallion_name=${encodeURIComponent(s.name)}`} variant="primary" icon="heart" className="-mt-3 w-full md:w-auto md:justify-self-start">Request a breeding</ButtonLink>
      )}

      {nothing && (
        <EmptyState icon="search" title="We don't have records for this stallion yet"
          body="He isn't on an incentive program's list we hold, and no member stands him. Check the spelling of the registered name."
          action={{ label: "Find a stallion", href: "/stallions" }} />
      )}

      {twins && !m && <PublicStallionChoices name={s.name} members={s.members} />}
      {m && <PublicStallionMember m={m} />}

      <PublicStallionPrograms s={s} />
      {m && <OffspringSection parentId={m.animal_id} parentName={m.name} sex="stallion" before={before} keep={twins ? { id: m.animal_id } : undefined} />}
      <PublicStallionSales s={s} />
      <PublicStallionInFoal s={s} />
      <PublicStallionMore s={s} />
    </div>
  );
}
