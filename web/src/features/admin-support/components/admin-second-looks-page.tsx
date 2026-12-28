import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { amOwner, secondLooks } from "../server/fair-decisions";
import { FilterLinks, NotOnYet } from "./bits";
import { SecondLookCard } from "./second-look-card";

export const adminSecondLooksMetadata: Metadata = { title: "Second looks" };

export async function AdminSecondLooks({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const open = (await searchParams).show !== "settled";
  const [looks, owner] = await Promise.all([secondLooks(open), amOwner()]);
  return (
    <>
      <PageHeader title="Second looks" sub="Members asking staff to look again at something that was hidden. Your answer is sent to the member." />
      <div className="mb-4">
        <FilterLinks label="Which ones" current={open ? "open" : "settled"}
          items={[{ key: "open", label: "Open", href: "/admin/second-looks" }, { key: "settled", label: "Settled", href: "/admin/second-looks?show=settled" }]} />
      </div>
      {looks.state === "error" ? <ErrorState title="Second looks didn't load" body="Reload the page to try again." />
        : looks.state === "missing" ? <NotOnYet what="Second looks" />
        : looks.rows.length === 0 ? <EmptyState icon="flag" title={open ? "Nobody is waiting" : "Nothing settled yet"}
            body={open ? "When a member asks for a second look, it shows up here." : "Second looks you have answered show up here."} />
        : <ul className="grid gap-3">{looks.rows.map((l) => <li key={l.id}><SecondLookCard look={l} owner={owner} /></li>)}</ul>}
    </>
  );
}
