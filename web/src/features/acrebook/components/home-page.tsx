import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";
import { RanchMap } from "./ranch-map";

export const homeMetadata: Metadata = { title: "AcreBook" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="AcreBook" sub="AcreBook reads its own records and the shared horse graph." />
      {data.animalUuid ? (
        <EntityShell entityType="land_parcel_paddock" entityUuid={data.animalUuid} title={data.title} role="Producer"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      <Card>Graph edges on file: {data.edges}</Card>
      {data.error ? (
        <ErrorState title="Could not load AcreBook" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <RanchMap rows={data.rows} />
      <RecordForm />
    </div>
  );
}
