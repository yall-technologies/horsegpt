import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listDlq } from "../server/read-graph";
import { replayDlqAction } from "../services/replay-dlq-action";
import { StudioReasonForm } from "./studio-reason-form";

export const dlqMetadata: Metadata = { title: "Graph dead-letter queue" };

export async function DlqPage() {
  await requireStudioAdmin();
  const rows = await listDlq();
  return (
    <>
      <PageHeader title="Dead-letter queue" sub="Replay a failed graph event after you write a reason." />
      {rows.rows.length === 0 ? <EmptyState icon="clock" title="Queue is empty" body="Failed graph events land here for one-tap replay." />
        : rows.rows.map((r) => (
          <div key={r.dlq_uuid} className="rounded-[12px] border border-line p-4">
            <p className="font-semibold">{r.dedupe_key} · {r.status}</p>
            <p className="text-[15px] text-muted">{r.error ?? "No error text"}</p>
            <StudioReasonForm action={replayDlqAction} hidden={{ id: r.dlq_uuid }} submit="Replay" />
          </div>
        ))}
    </>
  );
}
