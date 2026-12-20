"use client";
import { useMemo, useState } from "react";
import { ROADMAP_STATUSES, type RoadmapItemRow, type RoadmapStatus } from "../domain/studio-rows";
import { createRoadmapItemAction } from "../services/create-roadmap-action";
import { updateRoadmapItemAction } from "../services/update-roadmap-action";
import { StudioReasonForm } from "./studio-reason-form";

const PAGE_SIZE = 50;
const SHORT_SHA_LEN = 8;
const ITEM_ID_MAX = 64;
const PILLAR_MAX = 80;
const TITLE_MAX = 400;
const SPEC_ROWS = 3;
const SHA_MAX = 40;
const DEFAULT_SEQ_STEP = 10;

const GATE_LABELS = [
  { key: "schema_migrated", short: "Schema", label: "Schema migrated" },
  { key: "ui_wired", short: "UI", label: "UI wired" },
  { key: "e2e_tested", short: "E2E", label: "E2E tested" },
  { key: "gate_sh_passed", short: "Gate", label: "gate.sh passed" },
  { key: "prod_sha_verified", short: "Prod SHA", label: "Prod SHA verified" },
] as const;

function gateCount(row: RoadmapItemRow): number {
  let n = 0;
  if (row.schema_migrated) n += 1;
  if (row.ui_wired) n += 1;
  if (row.e2e_tested) n += 1;
  if (row.gate_sh_passed) n += 1;
  if (row.prod_sha_verified) n += 1;
  return n;
}

export function RoadmapBoard({ rows }: { rows: RoadmapItemRow[] }) {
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

  const counts = useMemo(() => {
    const byStatus: Record<RoadmapStatus, number> = {
      IDEA_BACKLOG: 0,
      APPROVED_FOR_BUILD: 0,
      ACTIVE_BRANCH: 0,
      GATE_VERIFIED: 0,
      DONE_LIVE: 0,
      PARKED: 0,
    };
    let archiveCount = 0;
    for (const r of rows) {
      byStatus[r.status] += 1;
      if (r.source_citation.startsWith("git-tag:archive/")) archiveCount += 1;
    }
    return { byStatus, archiveCount };
  }, [rows]);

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
  const nextSeq = (rows.at(-1)?.sequence_order ?? 0) + DEFAULT_SEQ_STEP;

  return (
    <div className="grid gap-5">
      <section aria-label="Roadmap summary" className="grid grid-cols-2 gap-3 md:grid-cols-7">
        <div className="card p-3">
          <p className="text-xs font-semibold uppercase text-muted">Total</p>
          <p className="mt-1 text-2xl font-bold">{rows.length}</p>
          <p className="text-xs text-muted">{counts.archiveCount} archive-linked</p>
        </div>
        {ROADMAP_STATUSES.map((st) => (
          <div key={st} className="card p-3">
            <p className="text-xs font-semibold uppercase text-muted">{st.replaceAll("_", " ")}</p>
            <p className="mt-1 text-2xl font-bold">{counts.byStatus[st]}</p>
          </div>
        ))}
      </section>

      <section aria-label="Active build lock" className="card p-4">
        <h2 className="text-base font-semibold">Single Active Build Lock (uq_one_active_build)</h2>
        {activeBuild ? (
          <div className="mt-2 grid gap-1 text-sm">
            <p className="font-semibold">
              {activeBuild.item_id} · [{activeBuild.pillar}] {activeBuild.title}
            </p>
            <p className="text-muted">Citation: <code>{activeBuild.source_citation}</code></p>
            <p className="text-muted">
              Gates passed: {gateCount(activeBuild)} / {GATE_LABELS.length}
              {" · "}
              {GATE_LABELS.map((g) => `${g.short}: ${activeBuild[g.key] ? "PASS" : "OPEN"}`).join(" | ")}
            </p>
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted">No item is currently in ACTIVE_BRANCH. Promote one approved item to start the next linear branch.</p>
        )}
      </section>

      <details className="card p-4">
        <summary className="cursor-pointer font-semibold">Add backlog item (IDEA_BACKLOG)</summary>
        <div className="mt-3">
          <StudioReasonForm action={createRoadmapItemAction} hidden={{}} submit="Save backlog item">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="field">
                <label htmlFor="rm-item-id">Item ID</label>
                <input id="rm-item-id" name="item_id" className="input" required maxLength={ITEM_ID_MAX} placeholder="S-0-04-100" />
              </div>
              <div className="field">
                <label htmlFor="rm-seq">Sequence order</label>
                <input id="rm-seq" name="sequence_order" type="number" className="input" required min={0} defaultValue={nextSeq} />
              </div>
              <div className="field">
                <label htmlFor="rm-pillar">Pillar</label>
                <input id="rm-pillar" name="pillar" className="input" required maxLength={PILLAR_MAX} placeholder="P0" />
              </div>
              <div className="field">
                <label htmlFor="rm-kind">Kind</label>
                <select id="rm-kind" name="kind" className="input" defaultValue="story">
                  <option value="story">story</option>
                  <option value="epic">epic</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="rm-title">Title</label>
              <input id="rm-title" name="title" className="input" required maxLength={TITLE_MAX} />
            </div>
            <div className="field">
              <label htmlFor="rm-citation">Source citation (must start with drive: or git-tag:archive/)</label>
              <input id="rm-citation" name="source_citation" className="input" required placeholder="git-tag:archive/blueprint/roadmap-20261219" />
            </div>
            <div className="field">
              <label htmlFor="rm-spec">Spec / notes</label>
              <textarea id="rm-spec" name="spec" className="input" rows={SPEC_ROWS} />
            </div>
          </StudioReasonForm>
        </div>
      </details>

      <section aria-label="Filter roadmap items" className="card grid gap-3 p-4 md:grid-cols-4">
        <div className="field">
          <label htmlFor="rm-filter-q">Search</label>
          <input
            id="rm-filter-q"
            type="search"
            className="input"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setLimit(PAGE_SIZE); }}
            placeholder="ID, title, tag, or spec"
          />
        </div>
        <div className="field">
          <label htmlFor="rm-filter-pillar">Pillar</label>
          <select id="rm-filter-pillar" className="input" value={pillar} onChange={(e) => { setPillar(e.target.value); setLimit(PAGE_SIZE); }}>
            <option value="ALL">All pillars</option>
            {pillars.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rm-filter-status">Status</label>
          <select id="rm-filter-status" className="input" value={status} onChange={(e) => { setStatus(e.target.value); setLimit(PAGE_SIZE); }}>
            <option value="ACTIVE_SCOPE">Active scope (hide PARKED)</option>
            <option value="ALL">All statuses (include PARKED)</option>
            {ROADMAP_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rm-filter-source">Citation source</label>
          <select
            id="rm-filter-source"
            className="input"
            value={sourceKind}
            onChange={(e) => { setSourceKind(e.target.value as "ALL" | "ARCHIVE" | "DRIVE"); setLimit(PAGE_SIZE); }}
          >
            <option value="ALL">All citations</option>
            <option value="ARCHIVE">Salvaged git-tag:archive/*</option>
            <option value="DRIVE">Drive sheet citations</option>
          </select>
        </div>
      </section>

      <p className="text-sm text-muted">
        Showing {visible.length} of {filtered.length} matching roadmap items ({rows.length} total, {counts.byStatus.PARKED} parked).
      </p>

      <div className="grid gap-3">
        {visible.map((item) => (
          <article key={item.id} className="card grid gap-2 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-xs font-mono text-muted">#{item.sequence_order}</span>
                <span className="font-mono text-sm font-semibold">{item.item_id}</span>
                <span className="rounded bg-soft px-2 py-0.5 text-xs font-semibold">{item.pillar}</span>
                <span className="rounded border border-line px-2 py-0.5 text-xs font-semibold">{item.status}</span>
              </div>
              <span className="text-xs font-mono text-muted">
                Gates {gateCount(item)}/{GATE_LABELS.length}
                {item.live_commit_sha ? ` · SHA ${item.live_commit_sha.slice(0, SHORT_SHA_LEN)}` : ""}
              </span>
            </div>
            <h3 className="text-base font-semibold">{item.title}</h3>
            <p className="text-xs text-muted">
              Citation: <code>{item.source_citation}</code>
              {item.spec ? ` · ${item.spec}` : ""}
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              {GATE_LABELS.map((g) => (
                <span key={g.key} className="rounded border border-line px-2 py-0.5">
                  {g.short}: {item[g.key] ? "YES" : "NO"}
                </span>
              ))}
            </div>
            <details className="mt-1">
              <summary className="cursor-pointer text-sm font-semibold">Update status &amp; gates</summary>
              <div className="mt-2">
                <StudioReasonForm action={updateRoadmapItemAction} hidden={{ id: item.id }} submit={`Update ${item.item_id}`}>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="field">
                      <label htmlFor={`st-${item.id}`}>Status</label>
                      <select id={`st-${item.id}`} name="status" className="input" defaultValue={item.status}>
                        {ROADMAP_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`sha-${item.id}`}>Live commit SHA (required for DONE_LIVE)</label>
                      <input
                        id={`sha-${item.id}`}
                        name="live_commit_sha"
                        className="input font-mono"
                        maxLength={SHA_MAX}
                        defaultValue={item.live_commit_sha ?? ""}
                        placeholder="8d5cdaac..."
                      />
                    </div>
                  </div>
                  <fieldset className="grid grid-cols-2 gap-2 md:grid-cols-5">
                    <legend className="mb-1 text-xs font-semibold text-muted">Mandatory completion gates</legend>
                    {GATE_LABELS.map((g) => (
                      <label key={g.key} className="inline-flex min-h-12 items-center gap-2 text-sm">
                        <input type="checkbox" name={g.key} defaultChecked={item[g.key]} />
                        <span>{g.label}</span>
                      </label>
                    ))}
                  </fieldset>
                </StudioReasonForm>
              </div>
            </details>
          </article>
        ))}
      </div>

      {filtered.length > visible.length && (
        <div>
          <button
            type="button"
            className="btn-secondary min-h-12 px-4 font-semibold"
            onClick={() => setLimit((n) => n + PAGE_SIZE)}
          >
            Show {Math.min(PAGE_SIZE, filtered.length - visible.length)} more items
          </button>
        </div>
      )}
    </div>
  );
}
