import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";
import { OutboxBoard } from "./outbox-board";

export const homeMetadata: Metadata = { title: "BarnBoss" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="BarnBoss" sub="BarnBoss reads its own records and the shared horse graph." />
      {data.animalUuid ? (
        <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      <Card>Graph edges on file: {data.edges}</Card>
      {data.error ? (
        <ErrorState title="Could not load BarnBoss" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <OutboxBoard />
      {data.outboxRows.length > 0 ? (
        <Card>
          <p>Synced feed logs</p>
          <ul className="mt-2 grid gap-2">
            {data.outboxRows.map((row) => (
              <li key={row.id}>{row.label}</li>
            ))}
          </ul>
        </Card>
      ) : null}
      {data.freeTextRows.length > 0 ? (
        <Card>
          <p>Barn vocabulary</p>
          <ul className="mt-2 grid gap-2">
            {data.freeTextRows.map((row) => (
              <li key={row.id}>{row.label}</li>
            ))}
          </ul>
        </Card>
      ) : null}
      <RecordForm />
    </div>
  );
}
