import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

export const homeMetadata: Metadata = { title: "SafeHaven" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="SafeHaven" sub="Rescues, fosters and rehab" data={data} entityType="animal" role="Horse">
      <RecordForm />
    </AppHome>
  );
}
