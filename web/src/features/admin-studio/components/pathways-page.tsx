import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listPathways, listRedirects } from "../server/read-graph";
import { togglePathwayAction } from "../services/toggle-pathway-action";
import { undoRedirectAction } from "../services/undo-redirect-action";
import { mergeUuidAction } from "../services/merge-uuid-action";
import { upsertEdgeAction } from "../services/upsert-edge-action";
import { revokeShareAction } from "../services/revoke-share-action";
import { StudioReasonForm } from "./studio-reason-form";

export const pathwaysMetadata: Metadata = { title: "Pathway switchboard" };

export async function PathwaysPage() {
  await requireStudioAdmin();
  const [paths, redirects] = await Promise.all([listPathways(), listRedirects()]);
  return (
    <>
      <PageHeader title="Pathway switchboard" sub="Turn graph pathways on or off. Every change is logged and can be undone." />
      {paths.rows.length === 0 ? <EmptyState icon="clock" title="No pathways yet" body="The Layer 8E change file seeds Day-1 and dormant pathways." />
        : (
          <ul className="grid gap-3">
            {paths.rows.map((p) => (
              <li key={p.pathway_uuid} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold">{p.pathway_key} · {p.enabled ? "On" : "Off"}</p>
                <p className="text-[15px] text-muted">{p.source_app} · {p.description}</p>
                <div className="mt-3">
                  <StudioReasonForm action={togglePathwayAction} hidden={{ key: p.pathway_key, enabled: p.enabled ? "false" : "true" }}
                    submit={p.enabled ? "Turn off" : "Turn on"} />
                </div>
              </li>
            ))}
          </ul>
        )}
      <h2 className="mt-8">Merge two UUIDs</h2>
      <StudioReasonForm action={mergeUuidAction} hidden={{}} submit="Merge">
        <label className="grid gap-1">Old UUID<input className="input min-h-12" name="old" required /></label>
        <label className="grid gap-1">Canonical UUID<input className="input min-h-12" name="canonical" required /></label>
      </StudioReasonForm>
      <h2 className="mt-8">Record a temporal edge</h2>
      <StudioReasonForm action={upsertEdgeAction} hidden={{}} submit="Save edge">
        <label className="grid gap-1">From UUID<input className="input min-h-12" name="from" required /></label>
        <label className="grid gap-1">To UUID<input className="input min-h-12" name="to" required /></label>
      </StudioReasonForm>
      <h2 className="mt-8">Revoke a share</h2>
      <StudioReasonForm action={revokeShareAction} hidden={{}} submit="Revoke share">
        <label className="grid gap-1">Share UUID<input className="input min-h-12" name="id" required /></label>
      </StudioReasonForm>
      <h2 className="mt-8">UUID redirects</h2>
      {redirects.rows.length === 0 ? <p className="text-muted">No merges waiting.</p>
        : redirects.rows.map((r) => (
          <div key={r.old_uuid} className="rounded-[12px] border border-line p-4">
            <p>{r.action} · {r.old_uuid} → {r.canonical_uuid}</p>
            <StudioReasonForm action={undoRedirectAction} hidden={{ id: r.old_uuid }} submit="Undo merge" />
          </div>
        ))}
    </>
  );
}
