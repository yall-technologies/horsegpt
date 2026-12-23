import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { PaperWorkbench } from "./paper-workbench";
import { FormatEditor } from "./format-editor";
import { ConflictBoard } from "./conflict-board";
import { CascadeForm } from "./cascade-form";

export const homeMetadata: Metadata = { title: "PaperTrail" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="PaperTrail" sub="Registration papers and transfers" data={data} entityType="animal" role="Horse">
      <PaperWorkbench farmRows={data.farmRows} existingFields={data.existingFields} />
      <ConflictBoard />
      <CascadeForm defaultAnimalId={data.animalUuid} horses={data.horses} />
      <FormatEditor />
    </AppHome>
  );
}
