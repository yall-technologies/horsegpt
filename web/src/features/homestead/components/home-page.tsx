import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "Homestead" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="Homestead" sub="Buildings and upkeep" data={data} entityType="place_venue" role="Producer">
      <RecordForm />
    </AppHome>
  );
}
