import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const arenaMetadata: Metadata = { title: "Arena" };

export async function ArenaPage() {
  return <PageHeader title="Arena" />;
}
