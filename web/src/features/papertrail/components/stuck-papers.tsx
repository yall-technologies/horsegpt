import { whenWords } from "@core/admin/when";
import { EmptyState } from "@core/ui";
import { fileTypeWords, sizeWords } from "../domain/plain-words";
import type { PaperKind, StuckPaper } from "../server/read-papers";
import { PutBackForm } from "./put-back-form";

/** Papers the reader gave up on. Never shows ids, file names or owners. */
export function StuckPapers({ papers, kinds, failed }: { papers: StuckPaper[]; kinds: PaperKind[]; failed: boolean }) {
  return (
    <section aria-labelledby="stuck-papers" className="mt-6 grid gap-2">
      <h2 id="stuck-papers" className="text-[19px]">Stuck papers</h2>
      {failed ? <p role="alert" className="error-box">Stuck papers couldn&rsquo;t load.</p>
        : papers.length === 0 ? <EmptyState icon="clock" title="No stuck papers" body="A paper the reader gives up on shows here." />
          : (
            <ul className="grid gap-3">
              {papers.map((p) => (
                <li key={p.job_id} className="grid gap-2 rounded-[12px] border border-line p-3 break-words">
                  <p className="font-semibold">{kinds.find((k) => k.code === p.kind)?.label ?? "Kind not known"}</p>
                  <p className="text-muted">
                    {fileTypeWords(p.mime_type)} · {sizeWords(p.size_bytes)} · Tries: {p.attempts}{p.finished_at ? ` · ${whenWords(p.finished_at)}` : ""}
                  </p>
                  <p>{p.error ?? "No reason was saved."}</p>
                  <PutBackForm job={p.job_id} />
                </li>
              ))}
            </ul>
          )}
    </section>
  );
}
