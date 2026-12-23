import type { Metadata } from "next";
import { AppHome, Card } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";
import { OutboxBoard } from "./outbox-board";

export const homeMetadata: Metadata = { title: "BarnBoss" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="BarnBoss" sub="Chores and barn notes" data={data} entityType="animal" role="Horse">
      <RecordForm />
      <OutboxBoard />
      {data.outboxRows.length > 0 ? (
        <Card>
          <h2 className="text-[18px]">Feed log</h2>
          <ul className="mt-2 grid gap-2">
            {data.outboxRows.map((row) => (
              <li key={row.id}>{row.label}</li>
            ))}
          </ul>
        </Card>
      ) : null}
      {data.freeTextRows.length > 0 ? (
        <Card>
          <h2 className="text-[18px]">Your barn words</h2>
          <ul className="mt-2 grid gap-2">
            {data.freeTextRows.map((row) => (
              <li key={row.id}>{row.label}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </AppHome>
  );
}
