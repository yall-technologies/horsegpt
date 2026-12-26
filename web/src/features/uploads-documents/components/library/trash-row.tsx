"use client";
import Link from "next/link";
import { useT } from "@core/i18n/client";
import { longDate } from "@/lib/care-dates";
import { deletePaperAction } from "../../actions/delete-paper-action";
import { restorePaperAction } from "../../actions/paper-actions";
import type { LibraryPaper } from "../../domain/library";
import { PaperActionButton } from "../paper-action-button";

const YMD_LENGTH = 10;

export function TrashRow({ paper }: { paper: LibraryPaper }) {
  const t = useT();
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
      <Link href={`/uploads/file/${paper.id}`} className="truncate font-semibold text-ink">{paper.name}</Link>
      <p className="text-[14.5px] text-muted">{[paper.kind_label, paper.undone_at && t("papers.trashedOn", { date: longDate(paper.undone_at.slice(0, YMD_LENGTH)) })].filter(Boolean).join(" · ")}</p>
      <div className="flex flex-wrap gap-2">
        <PaperActionButton action={() => restorePaperAction(paper.id)} label={t("papers.putBack")} icon="retry" />
        <PaperActionButton action={() => deletePaperAction(paper.id)} label={t("papers.deleteForGood")} sure={t("papers.deleteSure")} variant="danger" icon="trash" />
      </div>
    </li>
  );
}
