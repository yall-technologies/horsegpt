import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, ErrorState, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { PapersTools } from "./papers-tools";
import { PaperWorkbench } from "./paper-workbench";
import { FormatEditor } from "./format-editor";
import { ConflictBoard } from "./conflict-board";
import { CascadeForm } from "./cascade-form";

export const homeMetadata: Metadata = { title: "PaperTrail" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <div className="mx-auto grid max-w-3xl gap-4 bg-main text-ink">
      <PageHeader title="PaperTrail" sub="PaperTrail reads its own records and the shared horse graph." />
      {data.animalUuid ? (
        <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
          claimed={data.claimed} claimToken={data.claimToken} />
      ) : null}
      <Card>Graph edges on file: {data.edges}</Card>
      {data.error ? (
        <ErrorState title="Could not load PaperTrail" body={data.error} />
      ) : data.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing filed yet" body="Add the first record and it will show here." />
      ) : (
        <ul className="grid gap-3">
          {data.rows.map((row) => (
            <li key={row.id}><Card>{row.label}</Card></li>
          ))}
        </ul>
      )}
      <PapersTools />
      <FormatEditor />
      <ConflictBoard />
      <Card>
        <CascadeForm defaultAnimalId={data.animalUuid} />
      </Card>
      <PaperWorkbench farmRows={data.farmRows} existingFields={data.existingFields} />
    </div>
  );
}
