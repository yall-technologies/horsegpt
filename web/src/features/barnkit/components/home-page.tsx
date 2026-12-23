import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "BarnKit" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="BarnKit" sub="Trucks, trailers, tractors and tack" data={data} entityType="equipment_vehicle" role="Producer">
      <RecordForm />
    </AppHome>
  );
}
