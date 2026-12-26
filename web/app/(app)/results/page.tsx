import type { Metadata } from "next";
import Link from "next/link";
import { myResultsByHorse } from "@/lib/data/results";
import { dollars } from "@features/uploads-documents";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { ButtonLink } from "@core/ui/button";
import { ResultHistory } from "@features/uploads-documents";
import { ResultsTabs } from "@/components/results/results-tabs";
import { MyPublished } from "@features/results-standings/server";

export const metadata: Metadata = { title: "Results" };

// Every result for the member's horses, across producers and sources, newest first.
export default async function ResultsPage() {
  const r = await myResultsByHorse();
  const header = (sub?: string) => (
    <PageHeader title="Results" sub={sub ?? "Runs, placings and money for your horses, each with its source."}>
      <div className="mt-3"><ButtonLink href="/chat?attach=1" variant="secondary" icon="plus" size="sm">Add a report or results sheet</ButtonLink></div>
    </PageHeader>
  );
  const tabs = <ResultsTabs current="mine" />;
  if (!r.ok) return <>{header()}{tabs}<ErrorState title={r.missing ? "Results aren't switched on yet" : "Results can't be read right now"} body={r.error} /></>;
  if (!r.data.length) {
    return (
      <>
        {header()}
        {tabs}
        <div className="mb-5"><MyPublished /></div>
        <EmptyState icon="ribbon" title="We don't have your results yet"
          body={<>Add an Equistat report, a results sheet or a photo of a draw sheet and I&apos;ll file every run. Or <Link href="/results/find" className="underline">find published results</Link> for any horse or rider.</>}
          action={{ label: "Add a report in chat", href: "/chat?attach=1" }} />
      </>
    );
  }
  const won = r.data.reduce((t, g) => t + g.won, 0);
  const runs = r.data.reduce((t, g) => t + g.runs, 0);
  return (
    <>
      {header(`${r.data.length} ${r.data.length === 1 ? "horse" : "horses"} · ${runs} results · ${dollars(won)} won in HorseGPT data. Money only counts what we hold, never called lifetime.`)}
      {tabs}
      <div className="grid grid-cols-1 gap-5">
        <MyPublished />
        {r.data.map((g) => <ResultHistory key={g.horse} group={g} limit={12} />)}
      </div>
    </>
  );
}
