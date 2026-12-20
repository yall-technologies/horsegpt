"use client";
import { useT } from "@core/i18n/client";
import type { RoadmapItemRow } from "../domain/studio-rows";
import { createRoadmapItemAction } from "../services/create-roadmap-action";
import { StudioReasonForm } from "./studio-reason-form";

const ITEM_ID_MAX = 64;
const PILLAR_MAX = 80;
const TITLE_MAX = 400;
const SPEC_ROWS = 3;
const DEFAULT_SEQ_STEP = 10;

export function RoadmapAddForm({ rows }: { rows: RoadmapItemRow[] }) {
  const t = useT();
  const nextSeq = (rows.at(-1)?.sequence_order ?? 0) + DEFAULT_SEQ_STEP;
  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-semibold">{t("roadmap.add")}</summary>
      <div className="mt-3">
        <StudioReasonForm action={createRoadmapItemAction} hidden={{}} submit={t("roadmap.save")}>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="field">
              <label htmlFor="rm-item-id">{t("roadmap.itemId")}</label>
              <input id="rm-item-id" name="item_id" className="input" required maxLength={ITEM_ID_MAX} />
            </div>
            <div className="field">
              <label htmlFor="rm-seq">{t("roadmap.sequence")}</label>
              <input id="rm-seq" name="sequence_order" type="number" className="input" required min={0} defaultValue={nextSeq} />
            </div>
            <div className="field">
              <label htmlFor="rm-pillar">{t("roadmap.pillar")}</label>
              <input id="rm-pillar" name="pillar" className="input" required maxLength={PILLAR_MAX} />
            </div>
            <div className="field">
              <label htmlFor="rm-kind">{t("roadmap.kind")}</label>
              <select id="rm-kind" name="kind" className="input" defaultValue="story">
                <option value="story">{t("roadmap.story")}</option>
                <option value="epic">{t("roadmap.epic")}</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="rm-title">{t("roadmap.titleField")}</label>
            <input id="rm-title" name="title" className="input" required maxLength={TITLE_MAX} />
          </div>
          <div className="field">
            <label htmlFor="rm-citation">{t("roadmap.citationRule")}</label>
            <input id="rm-citation" name="source_citation" className="input" required />
          </div>
          <div className="field">
            <label htmlFor="rm-spec">{t("roadmap.spec")}</label>
            <textarea id="rm-spec" name="spec" className="input" rows={SPEC_ROWS} />
          </div>
        </StudioReasonForm>
      </div>
    </details>
  );
}
