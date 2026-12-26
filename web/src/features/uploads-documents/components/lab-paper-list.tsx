import Link from "next/link";
import { getT } from "@core/i18n/server";
import { Badge } from "@core/ui/badge";
import { labKey } from "../config/lab-words";
import { recordSaysOther, type KeptCoggins } from "../domain/coggins-record";
import type { LabPaper } from "../domain/lab-papers";
import { lineLabel } from "../domain/paper-lines";
import { PaperResultButton } from "./paper-result-button";

/** Each lab paper on its own, newest test first, with what couldn't be read said out loud.
 * recorded: this horse's Coggins records, or null when they aren't known. */
export async function LabPaperList({ papers, horseId, recorded }: { papers: LabPaper[]; horseId: string; recorded: KeptCoggins[] | null }) {
  const t = await getT();
  const label = (field: string) => { const key = labKey(field); return key ? t(key) : lineLabel(field.replace(/^care\./, ""), null); };
  return (
    <ul className="grid gap-2">
      {papers.map((p) => { const other = p.coggins && recorded ? recordSaysOther(recorded, p.testDate, p.result) : ""; return (
        <li key={p.key} className="grid gap-1.5 rounded-[16px] border border-line bg-card px-4 py-3">
          <p className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 font-semibold long-text">{p.coggins ? (p.testDate ? t("lab.cogginsOf", { date: p.testDate }) : t("lab.cogginsNoDate")) : p.file ?? t("facts.aPaper")}</span>
            {p.disagrees && <Badge tone="warn">{t("facts.disagree")}</Badge>}
          </p>
          <dl className="grid gap-1">
            {p.lines.filter((l) => l.field !== "care.test_date").map((l) => (
              <div key={l.field} className="flex flex-wrap gap-x-2"><dt className="text-[14.5px] text-muted">{label(l.field)}</dt><dd className="min-w-0 long-text">{l.value}</dd></div>
            ))}
          </dl>
          {p.coggins && !p.result && <p className="font-semibold">{t("lab.noResult")}</p>}
          {p.positive && <p className="error-box">{t("lab.positive")}</p>}
          {p.coggins && recorded && !recorded.some((k) => k.date === p.testDate) && (
            <p className="long-text">{t("lab.noRecord")} <Link href={`/health/coggins?horse=${horseId}`} className="inline-flex min-h-12 items-center font-semibold text-teal-dark underline underline-offset-4">{t("lab.scan")}</Link></p>
          )}
          {other && <div className="grid gap-1.5"><p className="long-text">{t(other === "positive" ? "lab.recordPositive" : "lab.recordNegative")}</p><PaperResultButton uploadId={p.key} horseId={horseId} /></div>}
          {p.coggins && p.file && <p className="text-[14.5px] text-muted long-text">{t("facts.from", { file: p.file })}</p>}
        </li>
      ); })}
    </ul>
  );
}
