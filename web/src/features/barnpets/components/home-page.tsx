import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "BarnPets" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="BarnPets" sub="Dogs, cats and barn friends" data={data} entityType="animal" role="Horse">
      <RecordForm defaultAnimalId={data.defaultAnimalId} horses={data.horses} />
    </AppHome>
  );
}
