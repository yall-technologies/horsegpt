import { getT } from "@core/i18n/server";
import { ErrorState } from "@core/ui/error-state";
import { Badge } from "@core/ui/badge";
import { lineLabel } from "../domain/paper-lines";
import { cogginsRecords } from "../services/coggins-records";
import { paperFacts, type PaperFact } from "../services/paper-facts";
import { isLabLine, labPapers } from "../domain/lab-papers";
import { LabPaperList } from "./lab-paper-list";
import { PickFactButton } from "./pick-fact-button";

const SHOWN = ["current", "disputed"];

// Lab test lines stay with their own paper. "From the papers" on a horse's Files tab: each detail with the paper it came from. When two papers disagree, the owner says which is right.
export async function PaperFacts({ horseId, canPick }: { horseId: string; canPick: boolean }) {
  const [t, r] = await Promise.all([getT(), paperFacts(horseId)]);
  if (r.state === "error") return <ErrorState title={t("facts.loadFail")} body={t("facts.loadFailBody")} />;
  const byField = new Map<string, PaperFact[]>();
  const shown = r.rows.filter((x) => SHOWN.includes(x.status));
  const papers = labPapers(shown);
  for (const f of shown.filter((x) => !isLabLine(x.field))) byField.set(f.field, [...(byField.get(f.field) ?? []), f]);
  if (!byField.size && !papers.length) return null;
  const recorded = papers.some((p) => p.coggins) ? await cogginsRecords(horseId) : null;
  return (
    <section id="from-papers" aria-labelledby="from-papers-h" className="grid gap-2 scroll-mt-20">
      <h2 id="from-papers-h">{t("facts.title")}</h2>
      <p className="text-[15px] text-muted">{t("facts.sub")}</p>
      {papers.length > 0 && <LabPaperList papers={papers} horseId={horseId} recorded={recorded} />}
      {byField.size > 0 && <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {[...byField.entries()].map(([field, facts]) => {
          const disputed = facts.some((f) => f.status === "disputed");
          return (
            <li key={field} className="grid gap-1.5 px-4 py-3">
              <p className="flex flex-wrap items-center gap-2 text-[14.5px] text-muted">{lineLabel(field, null)}{disputed && <Badge tone="warn">{t("facts.disagree")}</Badge>}</p>
              {(disputed ? facts : facts.slice(0, 1)).map((f) => (
                <div key={f.fact_id} className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 long-text"><span className="font-semibold">{f.value}</span> <span className="text-[14.5px] text-muted">{t("facts.from", { file: f.file_name ?? t("facts.aPaper") })}</span></p>
                  {disputed && canPick && <PickFactButton factId={f.fact_id} horseId={horseId} value={f.value} />}
                </div>
              ))}
            </li>
          );
        })}
      </ul>}
    </section>
  );
}
