"use client";
import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useT } from "@core/i18n/client";
import { ROADMAP_STATUSES, type RoadmapItemRow, type RoadmapStatus } from "../domain/studio-rows";
import { GATE_KEYS, overviewSummaries, statusCount } from "../domain/roadmap-view";
import { RoadmapAddForm } from "./roadmap-add-form";
import { RoadmapItemCard } from "./roadmap-item-card";

const PAGE_SIZE = 50;

function gateCount(row: RoadmapItemRow): number {
  return GATE_KEYS.filter((key) => row[key]).length;
}

export function RoadmapBoard({ rows }: { rows: RoadmapItemRow[] }) {
  const t = useT();
  const path = usePathname();
  const [pillar, setPillar] = useState<string>("ALL");
  const [status, setStatus] = useState<string>("ACTIVE_SCOPE");
  const [sourceKind, setSourceKind] = useState<"ALL" | "ARCHIVE" | "DRIVE">("ALL");
  const [query, setQuery] = useState<string>("");
  const [limit, setLimit] = useState<number>(PAGE_SIZE);

  const pillars = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) set.add(r.pillar);
    return Array.from(set).sort();
  }, [rows]);

  const archiveCount = useMemo(
    () => rows.filter((r) => r.source_citation.startsWith("git-tag:archive/")).length,
    [rows],
  );
  const phases = useMemo(() => overviewSummaries(rows), [rows]);
  const activeBuild = useMemo(() => rows.find((r) => r.status === "ACTIVE_BRANCH") ?? null, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (pillar !== "ALL" && r.pillar !== pillar) return false;
      if (status === "ACTIVE_SCOPE" && r.status === "PARKED") return false;
      if (status !== "ALL" && status !== "ACTIVE_SCOPE" && r.status !== status) return false;
      if (sourceKind === "ARCHIVE" && !r.source_citation.startsWith("git-tag:archive/")) return false;
      if (sourceKind === "DRIVE" && !r.source_citation.startsWith("drive:")) return false;
      if (q) {
        const hay = `${r.item_id} ${r.pillar} ${r.title} ${r.source_citation} ${r.spec}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, pillar, status, sourceKind, query]);

  const visible = filtered.slice(0, limit);

  return (
    <div role="tabpanel" id="roadmap-panel-overview" aria-labelledby="roadmap-tab-overview" className="grid min-w-0 gap-5">
      <section aria-label={t("roadmap.summary")} className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card min-w-0 p-3">
          <p className="break-words text-xs font-semibold uppercase text-muted">{t("roadmap.total")}</p>
          <p className="mt-1 text-2xl font-bold">{rows.length}</p>
          <p className="text-xs text-muted">{t("roadmap.archiveLinked", { n: archiveCount })}</p>
        </div>
        {ROADMAP_STATUSES.map((st) => (
          <div key={st} className="card min-w-0 p-3">
            <p className="break-words text-xs font-semibold uppercase text-muted">{st.replaceAll("_", " ")}</p>
            <p className="mt-1 text-2xl font-bold">{statusCount(rows, st as RoadmapStatus)}</p>
          </div>
        ))}
      </section>

      <section aria-label={t("roadmap.phaseOverview")} className="grid gap-3 md:grid-cols-3">
        {phases.map((phase) => (
          <a key={phase.phase} href={`${path}?tab=${encodeURIComponent(phase.phase)}`} className="card min-w-0 p-3 no-underline">
            <p className="text-xs font-semibold uppercase text-muted">{t("roadmap.phaseTab", { phase: phase.phase })}</p>
            <p className="mt-1 text-2xl font-bold">{t("roadmap.progressValue", { n: phase.progress })}</p>
            <p className="text-xs text-muted">
              {t("roadmap.phaseMeta", { done: phase.doneLive, approved: phase.approved, epics: phase.epics, stories: phase.stories })}
            </p>
          </a>
        ))}
      </section>

      <section aria-label={t("roadmap.activeLock")} className="card p-4">
        <h2 className="text-base font-semibold">{t("roadmap.activeLock")}</h2>
        {activeBuild ? (
          <div className="mt-2 grid gap-1 text-sm">
            <p className="font-semibold">{activeBuild.item_id} · [{activeBuild.pillar}] {activeBuild.title}</p>
            <p className="text-muted">{t("roadmap.citation")}: <code className="break-all">{activeBuild.source_citation}</code></p>
            <p className="text-muted">{t("roadmap.gates", { n: gateCount(activeBuild), total: GATE_KEYS.length })}</p>
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted">{t("roadmap.noActive")}</p>
        )}
      </section>

      <RoadmapAddForm rows={rows} />

      <section aria-label={t("roadmap.filters")} className="card grid gap-3 p-4 md:grid-cols-4">
        <div className="field">
          <label htmlFor="rm-filter-q">{t("roadmap.search")}</label>
          <input id="rm-filter-q" type="search" className="input" value={query}
            onChange={(e) => { setQuery(e.target.value); setLimit(PAGE_SIZE); }} />
        </div>
        <div className="field">
          <label htmlFor="rm-filter-pillar">{t("roadmap.pillar")}</label>
          <select id="rm-filter-pillar" className="input" value={pillar} onChange={(e) => { setPillar(e.target.value); setLimit(PAGE_SIZE); }}>
            <option value="ALL">{t("roadmap.allPillars")}</option>
            {pillars.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rm-filter-status">{t("roadmap.status")}</label>
          <select id="rm-filter-status" className="input" value={status} onChange={(e) => { setStatus(e.target.value); setLimit(PAGE_SIZE); }}>
            <option value="ACTIVE_SCOPE">{t("roadmap.activeScope")}</option>
            <option value="ALL">{t("roadmap.allStatuses")}</option>
            {ROADMAP_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rm-filter-source">{t("roadmap.citation")}</label>
          <select id="rm-filter-source" className="input" value={sourceKind}
            onChange={(e) => { setSourceKind(e.target.value as "ALL" | "ARCHIVE" | "DRIVE"); setLimit(PAGE_SIZE); }}>
            <option value="ALL">{t("roadmap.allCitations")}</option>
            <option value="ARCHIVE">{t("roadmap.archiveCitations")}</option>
            <option value="DRIVE">{t("roadmap.driveCitations")}</option>
          </select>
        </div>
      </section>

      <p className="text-sm text-muted">
        {t("roadmap.showing", { shown: visible.length, match: filtered.length, total: rows.length, parked: statusCount(rows, "PARKED") })}
      </p>

      <div className="grid gap-3">
        {visible.map((item) => <RoadmapItemCard key={item.id} item={item} editable />)}
      </div>

      {filtered.length > visible.length && (
        <div>
          <button type="button" className="btn-secondary min-h-12 px-4 font-semibold" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
            {t("roadmap.showMore", { n: Math.min(PAGE_SIZE, filtered.length - visible.length) })}
          </button>
        </div>
      )}
    </div>
  );
}
