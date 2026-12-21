import type { Metadata } from "next";
import { Card, EmptyState, EntityShell, PageHeader } from "@core/ui";
import { loadHome } from "../services/load-home";
import { PapersTools } from "./papers-tools";
import { PaperWorkbench } from "./paper-workbench";
import { FormatEditor } from "./format-editor";
import { ConflictBoard } from "./conflict-board";
import { runRegistrationCascadeAction } from "../actions/run-cascade";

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
      <FormatEditor />
      <ConflictBoard />
      <Card>
        <form action={runRegistrationCascadeAction} className="grid gap-2">
          <label className="grid gap-1">Horse UUID for registration cascade<input className="input min-h-12" name="animal" defaultValue={data.animalUuid} required /></label>
          <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Cascade registration papers</button>
        </form>
      </Card>
      <PaperWorkbench farmRows={data.farmRows} existingFields={data.existingFields} />
    </div>
  );
}
