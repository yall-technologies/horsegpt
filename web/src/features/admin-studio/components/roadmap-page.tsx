import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listRoadmapItems } from "../server/read-studio";
import { RoadmapBoard } from "./roadmap-board";

export const roadmapMetadata: Metadata = { title: "Roadmap" };

export async function RoadmapPage() {
  await requireStudioAdmin();
  const items = await listRoadmapItems();
  return (
    <>
      <PageHeader
        title="Build Tracker & Roadmap"
        sub="Single-active-branch release train. Every idea stays locked until all 5 gates and live main SHA are verified."
      />
      {items.state !== "ok" ? (
        <ErrorState title="The roadmap table isn't switched on yet." />
      ) : items.rows.length === 0 ? (
        <EmptyState title="No roadmap items yet" body="Seed horsegpt.roadmap_items or add a backlog item to begin." />
      ) : (
        <RoadmapBoard rows={items.rows} />
      )}
    </>
  );
}
