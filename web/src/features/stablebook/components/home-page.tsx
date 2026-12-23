import type { Metadata } from "next";
import { AppHome } from "@core/ui";
import { loadHome } from "../services/load-home";
import { StableBookDesk } from "./stablebook-desk";

export const homeMetadata: Metadata = { title: "StableBook" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="StableBook" sub="Names, owners and shares" data={data} entityType="animal" role="Horse">
      <StableBookDesk />
    </AppHome>
  );
}
