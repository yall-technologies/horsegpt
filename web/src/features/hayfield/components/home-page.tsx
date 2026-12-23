import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "HayField" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="HayField" sub="Hay on hand" data={data} entityType="land_parcel_paddock" role="Producer">
      <RecordForm />
    </AppHome>
  );
}
