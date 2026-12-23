import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";
import { CascadeForm } from "./cascade-form";

export const homeMetadata: Metadata = { title: "BrandBook" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="BrandBook" sub="Brands and inspections" data={data} entityType="identity_genetic_record" role="Producer">
      <RecordForm defaultAnimalId={data.defaultAnimalId} horses={data.horses} />
      <CascadeForm defaultAnimalId={data.defaultAnimalId} horses={data.horses} />
    </AppHome>
  );
}
