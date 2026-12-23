import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "AcreBook" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="AcreBook" sub="Pastures, fences and land" data={data} entityType="land_parcel_paddock" role="Producer">
      <RecordForm />
    </AppHome>
  );
}
