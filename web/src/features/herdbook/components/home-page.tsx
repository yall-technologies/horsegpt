import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "HerdBook" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="HerdBook" sub="Herds and turnout groups" data={data} entityType="herd_or_lot" role="Producer">
      <RecordForm defaultAnimalId={data.defaultAnimalId} horses={data.horses} />
    </AppHome>
  );
}
