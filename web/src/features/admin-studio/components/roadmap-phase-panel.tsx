"use client";
import { useT } from "@core/i18n/client";
import type { RoadmapItemRow } from "../domain/studio-rows";
import { rowsInPhase, summarizePhase } from "../domain/roadmap-view";
import { RoadmapItemCard } from "./roadmap-item-card";

export function RoadmapPhasePanel({ phase, rows }: { phase: string; rows: RoadmapItemRow[] }) {
  const t = useT();
  const summary = summarizePhase(phase, rows);
  const items = rowsInPhase(rows, phase);
  return (
    <section role="tabpanel" id={`roadmap-panel-${phase}`} aria-labelledby={`roadmap-tab-${phase}`} className="grid min-w-0 gap-5">
      <div aria-label={t("roadmap.phaseSummary", { phase })} className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-5">
        <SummaryTile label={t("roadmap.doneLive")} value={summary.doneLive} />
        <SummaryTile label={t("roadmap.approved")} value={summary.approved} />
        <SummaryTile label={t("roadmap.epics")} value={summary.epics} />
        <SummaryTile label={t("roadmap.stories")} value={summary.stories} />
        <SummaryTile label={t("roadmap.progress")} value={t("roadmap.progressValue", { n: summary.progress })} />
      </div>
      <p className="text-sm text-muted">{t("roadmap.phaseCount", { phase, n: summary.total })}</p>
      <div className="grid gap-3">
        {items.map((item) => <RoadmapItemCard key={item.id} item={item} editable />)}
      </div>
    </section>
  );
}

function SummaryTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card min-w-0 p-3">
      <p className="break-words text-xs font-semibold uppercase text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}
