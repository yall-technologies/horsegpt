"use client";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { takePaperResultAction } from "../actions/take-paper-result-action";

// "Use this paper's result": the member's word on a paper and a Coggins record that disagree.
export function PaperResultButton({ uploadId, horseId }: { uploadId: string; horseId: string }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const take = () => start(async () => setFailed(!(await takePaperResultAction(uploadId, horseId).catch(() => ({ ok: false }))).ok));
  return (
    <span className="grid gap-1 justify-items-start">
      <Button size="sm" onClick={take} disabled={busy} aria-busy={busy}>{t("lab.useThis")}</Button>
      {failed && <span role="alert" className="text-[14.5px] text-error">{t("facts.pickFail")}</span>}
    </span>
  );
}
