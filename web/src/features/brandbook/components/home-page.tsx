import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";
import { CascadeForm } from "./cascade-form";
import { brandCascadeTargets } from "../domain/cascade";

export const homeMetadata: Metadata = { title: "BrandBook" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="BrandBook" sub="BrandBook reads its own records and the shared horse graph." />
      {data.animalUuid ? (
        <EntityShell entityType="identity_genetic_record" entityUuid={data.animalUuid} title={data.title} role="Producer"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      <Card>Graph edges on file: {data.edges}</Card>
      {data.error ? (
        <ErrorState title="Could not load BrandBook" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <Card>Brand inspection cascade: {brandCascadeTargets().join(", ")}</Card>
      <Card>
        <CascadeForm defaultAnimalId={data.defaultAnimalId} />
      </Card>
      <RecordForm defaultAnimalId={data.defaultAnimalId} />
    </div>
  );
}
