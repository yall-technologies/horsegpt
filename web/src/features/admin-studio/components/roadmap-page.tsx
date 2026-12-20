import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getT } from "@core/i18n/server";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listRoadmapItems } from "../server/read-studio";
import { listRoadmapChangeRequests } from "../server/read-change-requests";
import { OVERVIEW_TAB, parseTab, phasesFromRows } from "../domain/roadmap-view";
import { RoadmapBoard } from "./roadmap-board";
import { RoadmapChangeRequests } from "./roadmap-change-requests";
import { RoadmapPhasePanel } from "./roadmap-phase-panel";
import { RoadmapTablist } from "./roadmap-tablist";

export const roadmapMetadata: Metadata = { title: "Roadmap" };

type RoadmapSearch = { tab?: string | string[] };

export async function RoadmapPage({ searchParams }: { searchParams?: Promise<RoadmapSearch> }) {
  await requireStudioAdmin();
  const t = await getT();
  const items = await listRoadmapItems();
  const changes = await listRoadmapChangeRequests();
  const params = searchParams ? await searchParams : {};
  const phases = items.state === "ok" ? phasesFromRows(items.rows) : [];
  const tab = parseTab(params.tab, phases);
  return (
    <>
      <PageHeader title={t("roadmap.title")} sub={t("roadmap.sub")} />
      {items.state !== "ok" ? (
        <ErrorState title={t("roadmap.off")} />
      ) : items.rows.length === 0 ? (
        <EmptyState title={t("roadmap.empty")} body={t("roadmap.emptyBody")} />
      ) : (
        <>
          <RoadmapTablist phases={phases} current={tab} />
          {tab === OVERVIEW_TAB ? <RoadmapBoard rows={items.rows} /> : <RoadmapPhasePanel phase={tab} rows={items.rows} />}
        </>
      )}
      {changes.state === "error" ? (
        <ErrorState title={t("roadmap.changesTitle")} />
      ) : (
        <RoadmapChangeRequests rows={changes.rows} missing={changes.state === "missing"} />
      )}
    </>
  );
}
