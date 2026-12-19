import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/data/admin";
import { wikiQueue } from "@features/chat-ai/services/wiki-queue";
import { day, fieldLabel, host, wikiHref } from "@features/chat-ai/domain/wiki-core";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { FactStatus, FactTrust } from "@features/chat-ai/components/wiki-trust";
import { ResolveForm } from "@features/chat-ai/components/wiki-resolve-form";
import { resolveAction } from "./actions";

export const metadata: Metadata = { title: "Wiki corrections" };

// Admin: corrections members sent on horse wiki facts, oldest first. Votes are shown for context only.
export default async function AdminWikiPage() {
  await requireAdmin();
  const q = await wikiQueue();
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Wiki corrections" sub="Members' suggested fixes to horse wiki facts. A higher-level source wins over votes; nothing is deleted." />
      {q.state !== "ok" ? <ErrorState title="The queue can't be read right now" body="Try again in a minute." />
        : !q.data.length ? <EmptyState icon="check" title="No corrections waiting" body="New ones show up here." />
        : (
          <ul className="grid gap-3">
            {q.data.map((r) => (
              <li key={r.dispute_id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-[1fr_360px] md:p-5">
                <div className="grid gap-1.5">
                  <Link href={wikiHref(r.subject_kind, r.subject_ref)} className="font-semibold">{r.subject_ref}</Link>
                  <p className="text-muted">{fieldLabel(r.field)}</p>
                  <p className="text-[18px] font-semibold">Now: {r.value}</p>
                  {r.proposed_value && <p className="text-[18px]">Suggested: <strong>{r.proposed_value}</strong></p>}
                  <div className="flex flex-wrap gap-2"><FactTrust level={r.trust_level} /><FactStatus status={r.fact_status} /></div>
                  <p>{r.reason}</p>
                  <p className="text-[15px] text-muted">
                    Sent {day(r.created_at)} · votes {r.up} right, {r.down} wrong
                    {r.evidence_url && <> · <a href={r.evidence_url} target="_blank" rel="noopener noreferrer nofollow">proof ({host(r.evidence_url)})</a></>}
                    {r.source_url && <> · <a href={r.source_url} target="_blank" rel="noopener noreferrer nofollow">our source ({host(r.source_url)})</a></>}
                  </p>
                </div>
                <ResolveForm dispute={r.dispute_id} proposed={r.proposed_value} action={resolveAction} />
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
