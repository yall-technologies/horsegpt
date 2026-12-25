import type { ReactNode } from "react";
import { getT } from "@core/i18n/server";
import { PageHeader } from "@core/ui/page-header";
import type { PaperFile } from "../../domain/paper-lines";
import { myHorseChoices } from "../../services/my-horse-choices";
import { PaperLinesForm } from "./paper-lines-form";

// "Check what I read": the lines of an upload before they go on the horse it belongs to.
export async function PaperLinesPage({ files, horseId, children }: { files: PaperFile[]; horseId: string | null; children?: ReactNode }) {
  const t = await getT();
  const horses = horseId ? [] : await myHorseChoices();
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title={t("lines.title")} sub={t("lines.sub")} />
      {(horseId || horses.length > 0) && <PaperLinesForm files={files} horses={horses} horseId={horseId} />}
      {children}
    </div>
  );
}
