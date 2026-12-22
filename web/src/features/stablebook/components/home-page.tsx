import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { StableBookDesk } from "./stablebook-desk";

export const homeMetadata: Metadata = { title: "StableBook" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="StableBook" sub="Your horses, barn names, and shared care profiles." />
      {data.animalUuid ? (
        <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      {data.error ? (
        <ErrorState title="Could not load StableBook" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <StableBookDesk />
    </div>
  );
}
