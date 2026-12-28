import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { settledLooks } from "../server/fair-decisions";
import { FilterLinks, NotOnYet } from "./bits";
import { SecondLooks } from "./second-looks";
import { SettledLookCard } from "./settled-look-card";

export const adminSecondLooksMetadata: Metadata = { title: "Second looks" };

export async function AdminSecondLooks({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const settled = (await searchParams).show === "settled";
  return (
    <>
      <PageHeader title="Second looks" sub="Members asking staff to look again at something that was hidden. The member is told what you decide." />
      <div className="mb-4">
        <FilterLinks label="Which ones" current={settled ? "settled" : "open"}
          items={[{ key: "open", label: "Open", href: "/admin/second-looks" }, { key: "settled", label: "Settled", href: "/admin/second-looks?show=settled" }]} />
      </div>
      {settled ? <Settled />
        : <SecondLooks empty={<EmptyState icon="flag" title="Nobody is waiting" body="When a member asks for a second look, it shows up here." />} />}
    </>
  );
}

async function Settled() {
  const looks = await settledLooks();
  if (looks.state === "error") return <ErrorState title="Second looks didn't load" body="Reload the page to try again." />;
  if (looks.state === "missing") return <NotOnYet what="Second looks" />;
  if (looks.rows.length === 0) return <EmptyState icon="flag" title="Nothing settled yet" body="Second looks you have answered show up here." />;
  return <ul className="grid gap-3">{looks.rows.map((l) => <li key={l.id}><SettledLookCard look={l} /></li>)}</ul>;
}
