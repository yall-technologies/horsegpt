import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "RanchWatch" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="RanchWatch" sub="Gate sensors, cameras, water troughs, and ranch alerts." />
      {data.animalUuid ? (
        <EntityShell entityType="device_sensor" entityUuid={data.animalUuid} title={data.title} role="Producer"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      {data.error ? (
        <ErrorState title="Could not load RanchWatch" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      
      <RecordForm />
    </div>
  );
}
