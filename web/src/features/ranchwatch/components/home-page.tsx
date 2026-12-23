import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "RanchWatch" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="RanchWatch" sub="Gates, water and ranch alerts" data={data} entityType="device_sensor" role="Producer">
      <RecordForm />
    </AppHome>
  );
}
