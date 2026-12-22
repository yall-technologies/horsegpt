import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { listNotebooks } from "../server/read-vaults";
import { KnowledgeUploadForm } from "./upload-form";
import { answerWithCitation, PRECEDENCE_AMEND, PRECEDENCE_FAQ, PRECEDENCE_GROUND, PRECEDENCE_SEASON } from "../domain/rrf";

export const knowledgeMetadata: Metadata = { title: "Knowledge vaults" };
const ISO_DATE_LEN = 10;

export async function KnowledgePage() {
  const notebooks = await listNotebooks();
  const todayIso = new Date().toISOString().slice(0, ISO_DATE_LEN);
  return (
    <>
      <PageHeader title="Knowledge vaults" sub="Public rulebooks and private business notebooks, with citations." />
      <KnowledgeUploadForm />
      <p className="sr-only">{answerWithCitation([], "none", todayIso, "rule").text}{PRECEDENCE_GROUND}{PRECEDENCE_AMEND}{PRECEDENCE_SEASON}{PRECEDENCE_FAQ}</p>
      {notebooks.rows.length === 0
        ? <EmptyState icon="clock" title="No notebooks yet" body="Upload a rulebook or business policy to start a vault." />
        : (
          <ul className="grid gap-3">
            {notebooks.rows.map((n) => (
              <li key={n.id} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold">{n.title}</p>
                <p className="text-[15px] text-muted">{n.visibility}</p>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
