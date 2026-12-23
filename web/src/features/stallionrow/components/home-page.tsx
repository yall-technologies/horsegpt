import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "StallionRow" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="StallionRow" sub="Stallions, tanks and breeding" data={data} entityType="animal" role="Breeder">
      <RecordForm defaultAnimalId={data.animalUuid} horses={data.horses} />
    </AppHome>
  );
}
