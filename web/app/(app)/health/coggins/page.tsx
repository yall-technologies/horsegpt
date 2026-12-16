import type { Metadata } from "next";
import Link from "next/link";
import { CogginsScan } from "@/components/health/coggins-scan";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { COGGINS_STATE_NOTE } from "@/lib/vaccines";

export const metadata: Metadata = { title: "Scan a Coggins" };

// Photo or PDF of a Coggins -> the AI reads the test date, result and numbers -> the member checks and saves.
export default async function CogginsPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const { horse } = await searchParams;
  const horses = await listHorses();
  const list = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const fixed = list.find((h) => h.id === horse);
  return (
    <div className="mx-auto grid max-w-[640px] gap-4">
      <nav aria-label="Breadcrumb" className="text-[15px]"><Link href={fixed ? `/horses/${fixed.id}` : "/health/shots"} className="font-semibold text-teal-dark underline underline-offset-4">{fixed ? `Back to ${fixed.name}` : "Back to vaccines and Coggins"}</Link></nav>
      <PageHeader title={fixed ? `Scan ${fixed.name}'s Coggins` : "Scan a Coggins"} sub="Take a photo of the paper or pick the PDF. The AI reads the dates; you check them and tap Save. The paper is kept in the horse's files, and a reminder goes on the calendar before it runs out." />
      {horses.failed ? <ErrorState title="Your horses can't load right now" body="Try again in a minute." />
        : !list.length ? <EmptyState icon="horse" title="Add a horse first" body="A Coggins belongs to a horse." action={{ label: "Add a horse", href: "/horses/new" }} />
        : <CogginsScan horses={list} horseId={fixed?.id} />}
      <p className="long-text text-[15px] text-muted">{COGGINS_STATE_NOTE}</p>
    </div>
  );
}
