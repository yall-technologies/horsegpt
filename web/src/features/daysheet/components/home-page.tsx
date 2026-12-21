import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { ActionCards } from "./action-cards";
import { VoiceLog } from "./voice-log";

export const homeMetadata: Metadata = { title: "DaySheet" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="DaySheet" sub="DaySheet reads its own records and the shared horse graph." />
      {data.animalUuid ? (
        <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      <Card>Graph edges on file: {data.edges}</Card>
      {data.error ? (
        <ErrorState title="Could not load DaySheet" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <ActionCards />
      <VoiceLog />
      {data.voiceLogs.length > 0 ? (
        <Card>
          <p>Recent barn notes</p>
          <ul className="mt-2 grid gap-2">
            {data.voiceLogs.map((row) => (
              <li key={row.id}>{row.label}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
