import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { ICON } from "../config/limits";
import { PapersTools } from "./papers-tools";

export const homeMetadata: Metadata = { title: "PaperTrail" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="PaperTrail" sub="PaperTrail keeps this ranch work on the shared horse graph." />
      <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
        claimed={data.claimed} claimToken={data.claimToken} />
      {data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <PapersTools />
      <p className="sr-only">Icon size {ICON.mark}</p>
    </div>
  );
}
