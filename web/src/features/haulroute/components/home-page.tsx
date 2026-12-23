import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RosterShare } from "./roster-share";

export const homeMetadata: Metadata = { title: "HaulRoute" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="HaulRoute" sub="Trips and hauling papers" data={data} entityType="animal" role="Horse">
      <RosterShare />
    </AppHome>
  );
}
