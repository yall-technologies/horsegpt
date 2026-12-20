"use client";
import { useT } from "@core/i18n/client";
import { ROADMAP_STATUSES, type RoadmapItemRow } from "../domain/studio-rows";
import { GATE_KEYS, laneOf, SHORT_SHA_LEN } from "../domain/roadmap-view";
import { updateRoadmapItemAction } from "../services/update-roadmap-action";
import { StudioReasonForm } from "./studio-reason-form";

const SHA_MAX = 40;
const GATE_LABEL = {
  schema_migrated: "roadmap.gate.schema_migrated",
  ui_wired: "roadmap.gate.ui_wired",
  e2e_tested: "roadmap.gate.e2e_tested",
  gate_sh_passed: "roadmap.gate.gate_sh_passed",
  prod_sha_verified: "roadmap.gate.prod_sha_verified",
} as const;

function gateCount(row: RoadmapItemRow): number {
  return GATE_KEYS.filter((key) => row[key]).length;
}

export function RoadmapItemCard({ item, editable }: { item: RoadmapItemRow; editable: boolean }) {
  const t = useT();
  const lane = laneOf(item.spec);
  return (
    <article className="card grid min-w-0 gap-2 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xs font-mono text-muted">#{item.sequence_order}</span>
          <span className="font-mono text-sm font-semibold">{item.item_id}</span>
          <span className="rounded bg-soft px-2 py-0.5 text-xs font-semibold">{item.pillar}</span>
          <span className="rounded border border-line px-2 py-0.5 text-xs font-semibold">{item.kind}</span>
          {lane ? <span className="rounded border border-line px-2 py-0.5 text-xs font-semibold">{t("roadmap.lane", { lane })}</span> : null}
          <span className="rounded border border-line px-2 py-0.5 text-xs font-semibold">{item.status}</span>
        </div>
        <span className="text-xs font-mono text-muted">
          {t("roadmap.gates", { n: gateCount(item), total: GATE_KEYS.length })}
          {item.live_commit_sha ? ` · ${t("roadmap.sha", { sha: item.live_commit_sha.slice(0, SHORT_SHA_LEN) })}` : ""}
        </span>
      </div>
      <h3 className="text-base font-semibold">{item.title}</h3>
      <p className="text-xs text-muted">
        {t("roadmap.citation")}: <code className="break-all">{item.source_citation}</code>
        {item.spec ? ` · ${item.spec}` : ""}
      </p>
      {editable ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-sm font-semibold">{t("roadmap.update")}</summary>
          <div className="mt-2">
            <StudioReasonForm action={updateRoadmapItemAction} hidden={{ id: item.id }} submit={t("roadmap.updateItem", { id: item.item_id })}>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="field">
                  <label htmlFor={`st-${item.id}`}>{t("roadmap.status")}</label>
                  <select id={`st-${item.id}`} name="status" className="input" defaultValue={item.status}>
                    {ROADMAP_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`sha-${item.id}`}>{t("roadmap.liveSha")}</label>
                  <input
                    id={`sha-${item.id}`}
                    name="live_commit_sha"
                    className="input font-mono"
                    maxLength={SHA_MAX}
                    defaultValue={item.live_commit_sha ?? ""}
                  />
                </div>
              </div>
              <fieldset className="grid grid-cols-2 gap-2 md:grid-cols-5">
                <legend className="mb-1 text-xs font-semibold text-muted">{t("roadmap.gateLegend")}</legend>
                {GATE_KEYS.map((key) => (
                  <label key={key} className="inline-flex min-h-12 items-center gap-2 text-sm">
                    <input type="checkbox" name={key} defaultChecked={item[key]} />
                    <span>{t(GATE_LABEL[key])}</span>
                  </label>
                ))}
              </fieldset>
            </StudioReasonForm>
          </div>
        </details>
      ) : null}
    </article>
  );
}
