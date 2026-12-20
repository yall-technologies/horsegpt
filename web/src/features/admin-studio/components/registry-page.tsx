import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getT } from "@core/i18n/server";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listEdits } from "../server/read-proof";
import { saveEditAction } from "../services/save-edit-action";
import { StudioReasonForm } from "./studio-reason-form";

export const registryMetadata: Metadata = { title: "Edit registry" };
const FEATURE_MAX = 80;
const MESSAGE_MAX = 500;
const ROADMAP_MAX = 40;

export async function RegistryPage() {
  await requireStudioAdmin();
  const t = await getT();
  const edits = await listEdits();
  return (
    <>
      <PageHeader title={t("registry.title")} sub={t("registry.sub")} />
      <StudioReasonForm action={saveEditAction} hidden={{}} submit={t("registry.save")}>
        <div className="field">
          <label htmlFor="feature">{t("registry.feature")}</label>
          <input id="feature" name="feature" className="input" required maxLength={FEATURE_MAX} />
        </div>
        <div className="field">
          <label htmlFor="message">{t("registry.message")}</label>
          <input id="message" name="message" className="input" required maxLength={MESSAGE_MAX} />
        </div>
        <div className="field">
          <label htmlFor="roadmap">{t("registry.roadmap")}</label>
          <input id="roadmap" name="roadmap" className="input" maxLength={ROADMAP_MAX} />
        </div>
      </StudioReasonForm>
      {edits.state === "error" ? <ErrorState title={t("registry.loadFail")} />
        : edits.state === "missing" ? <EmptyState icon="clock" title={t("registry.missing")} body={t("registry.missingBody")} />
        : edits.rows.length === 0 ? <EmptyState icon="clock" title={t("registry.empty")} body={t("registry.emptyBody")} />
        : (
          <ul className="mt-5 grid gap-4">
            {edits.rows.map((e) => (
              <li key={e.id} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold">{e.edit_id} · {e.feature_id}</p>
                <p className="mt-2">{e.reason}</p>
                <p className="mt-1 text-[14px] text-muted">{e.message_ref}{e.roadmap_item ? ` · ${e.roadmap_item}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
