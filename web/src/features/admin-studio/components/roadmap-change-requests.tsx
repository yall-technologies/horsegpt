"use client";
import { useT } from "@core/i18n/client";
import { CHANGE_TYPES, rcSteps, type RoadmapChangeRequestRow } from "../domain/change-request-view";
import { createChangeRequestAction } from "../services/create-change-request-action";
import { decideChangeRequestAction } from "../services/decide-change-request-action";
import { StudioReasonForm } from "./studio-reason-form";

const TYPE_LABEL = {
  add: "roadmap.changesType.add",
  remove: "roadmap.changesType.remove",
  reorder: "roadmap.changesType.reorder",
  rescope: "roadmap.changesType.rescope",
} as const;

export function RoadmapChangeRequests({
  rows, missing,
}: { rows: RoadmapChangeRequestRow[]; missing: boolean }) {
  const t = useT();
  return (
    <section aria-label={t("roadmap.changesTitle")} className="card grid gap-4 p-4" data-testid="roadmap-change-requests">
      <div>
        <h2 className="text-base font-semibold">{t("roadmap.changesTitle")}</h2>
        <p className="text-sm text-muted">{t("roadmap.changesSub")}</p>
      </div>
      {missing ? <p className="text-sm text-muted">{t("roadmap.changesOff")}</p> : null}
      <StudioReasonForm action={createChangeRequestAction} hidden={{}} submit={t("roadmap.changesSubmit")}>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="field">
            <label htmlFor="rc-type">{t("roadmap.changesType")}</label>
            <select id="rc-type" name="change_type" className="input" defaultValue="rescope">
              {CHANGE_TYPES.map((kind) => (
                <option key={kind} value={kind}>{t(TYPE_LABEL[kind])}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rc-item">{t("roadmap.itemId")}</label>
            <input id="rc-item" name="item_id" className="input" required maxLength={64} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="rc-why">{t("roadmap.changesWhy")}</label>
          <textarea id="rc-why" name="rationale" className="input" rows={3} required minLength={8} maxLength={2000} />
        </div>
        <div className="field">
          <label htmlFor="rc-pr">{t("roadmap.changesPr")}</label>
          <input id="rc-pr" name="pr_link" className="input" maxLength={500} />
        </div>
      </StudioReasonForm>
      {rows.length === 0 && !missing ? <p className="text-sm text-muted">{t("roadmap.changesEmpty")}</p> : null}
      <ul className="grid gap-3">
        {rows.map((row) => (
          <li key={row.id} className="rounded-[12px] border border-line p-3" data-testid="roadmap-change-row">
            <p className="font-semibold">{row.item_id} · {row.change_type} · {row.approval_status}</p>
            <p className="text-sm">{row.rationale}</p>
            {row.pr_link ? <p className="text-sm text-muted">{row.pr_link}</p> : null}
            <ol className="mt-2 flex flex-wrap gap-2 text-xs">
              {rcSteps(row).map((step) => (
                <li key={step.id} className={step.done ? "font-semibold" : "text-muted"}>
                  {step.id} {step.done ? t("roadmap.changesDone") : t("roadmap.changesOpen")}
                </li>
              ))}
            </ol>
            {row.approval_status === "proposed" ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <StudioReasonForm action={decideChangeRequestAction} hidden={{ id: row.id, decision: "accepted" }} submit={t("roadmap.changesAccept")} />
                <StudioReasonForm action={decideChangeRequestAction} hidden={{ id: row.id, decision: "rejected" }} submit={t("roadmap.changesReject")} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
