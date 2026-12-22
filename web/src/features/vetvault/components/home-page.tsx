import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";
import { VaultTools } from "./vault-tools";

export const homeMetadata: Metadata = { title: "VetVault" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="VetVault" sub="VetVault reads its own records and the shared horse graph." />
      {data.animalUuid ? (
        <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      <Card>Graph edges on file: {data.edges}</Card>
      {data.error ? (
        <ErrorState title="Could not load VetVault" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <VaultTools defaultAnimalId={data.animalUuid} />
      <RecordForm defaultAnimalId={data.animalUuid} />
    </div>
  );
}
