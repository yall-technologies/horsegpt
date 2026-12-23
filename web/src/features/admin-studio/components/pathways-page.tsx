import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listRedirects } from "../server/read-graph";
import { listPathways } from "../server/read-nodes";
import { togglePathwayAction } from "../services/toggle-pathway-action";
import { undoRedirectAction } from "../services/undo-redirect-action";
import { mergeUuidAction } from "../services/merge-uuid-action";
import { upsertEdgeAction } from "../services/upsert-edge-action";
import { revokeShareAction } from "../services/revoke-share-action";
import { RecordLookup } from "./record-lookup";
import { StudioReasonForm } from "./studio-reason-form";

export const pathwaysMetadata: Metadata = { title: "Pathway switchboard" };

type PathwaysSearch = { q?: string; page?: string; node?: string };

export async function PathwaysPage({ searchParams }: { searchParams?: Promise<PathwaysSearch> }) {
  await requireStudioAdmin();
  const params = (await searchParams) ?? {};
  const q = String(params.q ?? "");
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const [paths, redirects] = await Promise.all([listPathways(q, page), listRedirects()]);
  const pageHref = (n: number) => `?${new URLSearchParams({ q, page: String(n) })}`;
  return (
    <>
      <PageHeader title="Pathway switchboard" sub="Turn graph pathways on or off. Every change is logged and can be undone." />
      <RecordLookup query={String(params.node ?? "").trim()} />
      <h2 className="mt-8">Pathways</h2>
      <form className="my-3 flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 flex-1 gap-1">Search pathways
          <input className="input min-h-12" type="search" name="q" defaultValue={q} />
        </label>
        <button className="btn btn-secondary min-h-12" type="submit">Search</button>
      </form>
      {paths.state === "error" ? <ErrorState title="Pathways didn't load" body="Reload the page to try again." />
        : paths.rows.length === 0 ? <EmptyState icon="clock" title="No pathways here" body="Try another word, or clear the search." />
        : (
          <ul className="grid grid-cols-1 gap-3">
            {paths.rows.map((p) => (
              <li key={p.pathway_uuid} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold long-text">{p.pathway_key} · {p.enabled ? "On" : "Off"}</p>
                <p className="text-[15px] text-muted">{p.source_app} · {p.description}</p>
                <div className="mt-3">
                  <StudioReasonForm action={togglePathwayAction} hidden={{ key: p.pathway_key, enabled: p.enabled ? "false" : "true" }}
                    submit={p.enabled ? "Turn off" : "Turn on"} />
                </div>
              </li>
            ))}
          </ul>
        )}
      <nav aria-label="Pathway pages" className="mt-4 flex gap-6">
        {page > 1 && <Link className="inline-block py-3 font-semibold underline" href={pageHref(page - 1)}>Previous</Link>}
        {paths.more && <Link className="inline-block py-3 font-semibold underline" href={pageHref(page + 1)}>Next</Link>}
      </nav>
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
