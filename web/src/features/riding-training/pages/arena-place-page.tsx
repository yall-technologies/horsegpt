import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const arenaPlaceMetadata: Metadata = { title: "Arena markers" };

export async function ArenaPlacePage() {
  return <PageHeader title="Arena markers" />;
}
