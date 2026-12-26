import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getT } from "@core/i18n/server";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAsks } from "../server/read-studio";
import { saveAskAction } from "../services/save-ask-action";
import { triageAskAction } from "../services/triage-ask-action";
import { linkAskAction } from "../services/link-ask-action";
import { StudioReasonForm } from "./studio-reason-form";

export const asksMetadata: Metadata = { title: "Asks" };

export async function AsksPage() {
  await requireStudioAdmin();
  const t = await getT();
  const asks = await listAsks();
  const open = asks.rows.filter((a) => a.status !== "declined");
  return (
    <>
      <PageHeader title={t("asks.title")} sub={t("asks.sub")} />
      <StudioReasonForm action={saveAskAction} hidden={{}} submit={t("asks.save")}>
        <div className="field">
          <label htmlFor="raw">{t("asks.raw")}</label>
          <textarea id="raw" name="raw" className="input" rows={4} required maxLength={20000} />
        </div>
      </StudioReasonForm>
      {asks.state === "error" ? <ErrorState title={t("asks.loadFail")} body={t("asks.loadFailBody")} />
        : asks.state === "missing" ? <EmptyState icon="clock" title={t("asks.off")} body={t("asks.offBody")} />
        : asks.rows.length === 0 ? <div className="mt-6"><EmptyState icon="clock" title={t("asks.empty")} body={t("asks.emptyBody")} /></div>
        : (
          <ul className="mt-5 grid gap-4">
            {asks.rows.map((a) => (
              <li key={a.id} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold">{a.ask_no} · {a.status}</p>
                <p className="mt-1 text-[14px] text-muted">{a.id}</p>
                <p className="mt-2 whitespace-pre-wrap">{a.raw_text}</p>
                <p className="mt-2 text-[14px] text-muted">
                  {a.roadmap_item ?? "—"} · {a.pr_url ?? "—"} · {a.proof_run_id ?? "—"} · {a.feature_id ?? "—"} · {a.message_ref ?? "—"}
                </p>
                {a.status === "open" && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <StudioReasonForm action={triageAskAction} hidden={{ id: a.id, status: "accepted" }} submit={t("asks.accept")} />
                    <StudioReasonForm action={triageAskAction} hidden={{ id: a.id, status: "duplicate" }} submit={t("asks.duplicate")}
                      extra={<DuplicatePick id={a.id} others={open.filter((o) => o.id !== a.id)} pick={t("asks.dupPick")} empty={t("asks.dupPickEmpty")} />} />
                    <StudioReasonForm action={triageAskAction} hidden={{ id: a.id, status: "declined" }} submit={t("asks.decline")} />
                  </div>
                )}
                <div className="mt-3">
                  <StudioReasonForm action={linkAskAction} hidden={{ id: a.id }} submit={t("asks.link")}>
                    <div className="field"><label htmlFor={`rm-${a.id}`}>{t("asks.roadmap")}</label>
                      <input id={`rm-${a.id}`} name="roadmap" className="input" defaultValue={a.roadmap_item ?? ""} /></div>
                    <div className="field"><label htmlFor={`pr-${a.id}`}>{t("asks.pr")}</label>
                      <input id={`pr-${a.id}`} name="pr" className="input" defaultValue={a.pr_url ?? ""} /></div>
                    <div className="field"><label htmlFor={`pf-${a.id}`}>{t("asks.proof")}</label>
                      <input id={`pf-${a.id}`} name="proof" className="input" defaultValue={a.proof_run_id ?? ""} /></div>
                    <div className="field"><label htmlFor={`ft-${a.id}`}>{t("asks.feature")}</label>
                      <input id={`ft-${a.id}`} name="feature" className="input" defaultValue={a.feature_id ?? ""} /></div>
                    <div className="field"><label htmlFor={`ms-${a.id}`}>{t("asks.message")}</label>
                      <input id={`ms-${a.id}`} name="message" className="input" defaultValue={a.message_ref ?? ""} /></div>
                  </StudioReasonForm>
                </div>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}

function DuplicatePick({ id, others, pick, empty }: {
  id: string; others: { id: string; ask_no: string }[]; pick: string; empty: string;
}) {
  return (
    <div className="field">
      <label htmlFor={`dup-${id}`}>{pick}</label>
      <select id={`dup-${id}`} name="dup" className="input" required defaultValue="">
        <option value="" disabled>{empty}</option>
        {others.map((o) => <option key={o.id} value={o.id}>{o.ask_no} · {o.id}</option>)}
      </select>
    </div>
  );
}
