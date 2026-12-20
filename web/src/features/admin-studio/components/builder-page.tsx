import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getT } from "@core/i18n/server";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listRoadmapItems } from "../server/read-studio";
import { listBuilderRuns } from "../server/read-proof";
import { claimBuildAction } from "../services/claim-build-action";
import { StudioReasonForm } from "./studio-reason-form";

export const builderMetadata: Metadata = { title: "Continuous builder" };

function playbookOf(spec: string): string {
  const hit = spec.split("|").map((p) => p.trim()).find((p) => p.startsWith("playbook="));
  return hit ? hit.slice("playbook=".length) : "mini-app";
}

export async function BuilderPage() {
  await requireStudioAdmin();
  const t = await getT();
  const [items, runs] = await Promise.all([listRoadmapItems(), listBuilderRuns()]);
  const stories = items.rows.filter((r) => r.kind === "story");
  const active = stories.find((r) => r.status === "ACTIVE_BRANCH");
  const next = active ?? stories.filter((r) => r.status === "APPROVED_FOR_BUILD")
    .sort((a, b) => a.sequence_order - b.sequence_order)[0];
  return (
    <>
      <PageHeader title={t("builder.title")} sub={t("builder.sub")} />
      {items.state !== "ok" ? <ErrorState title={t("builder.loadFail")} />
        : !next ? <EmptyState icon="clock" title={t("builder.none")} body={t("builder.noneBody")} />
        : (
          <section className="mb-6 rounded-[12px] border border-line p-4">
            <p className="font-semibold">{next.item_id} · {next.status}</p>
            <p className="mt-1">{next.title}</p>
            <p className="mt-1 text-[15px] text-muted">{t("builder.playbook")}: {playbookOf(next.spec)}</p>
            {!active && <div className="mt-4"><StudioReasonForm action={claimBuildAction} hidden={{}} submit={t("builder.claim")} /></div>}
          </section>
        )}
      <h2 className="mb-3 text-[18px] font-semibold">{t("builder.runs")}</h2>
      {runs.state === "missing" ? <p className="text-[15px] text-muted">{t("builder.missing")}</p>
        : runs.rows.length === 0 ? <p className="text-[15px] text-muted">{t("builder.noRuns")}</p>
        : (
          <ul className="grid gap-2 text-[15px]">
            {runs.rows.map((r) => <li key={r.id}>{r.roadmap_item} · {r.playbook_id} · {r.branch} · {r.status}</li>)}
          </ul>
        )}
    </>
  );
}
