import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";
import { VaultTools } from "./vault-tools";

export const homeMetadata: Metadata = { title: "VetVault" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="VetVault" sub="Coggins, shots and vet visits" data={data} entityType="animal" role="Horse">
      <VaultTools defaultAnimalId={data.animalUuid} horses={data.horses} />
      <RecordForm defaultAnimalId={data.animalUuid} horses={data.horses} />
    </AppHome>
  );
}
