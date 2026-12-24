"use client";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { pickPaperFactAction } from "../actions/pick-paper-fact-action";

// "This one is right": the owner's word on two papers that disagree. The other paper's line is kept on file.
export function PickFactButton({ factId, horseId, value }: { factId: string; horseId: string; value: string }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const pick = () => start(async () => setFailed(!(await pickPaperFactAction(factId, horseId).catch(() => ({ ok: false }))).ok));
  return (
    <span className="grid gap-1">
      <Button size="sm" onClick={pick} disabled={busy} aria-label={`${t("facts.right")}: ${value}`}>{t("facts.right")}</Button>
      {failed && <span role="alert" className="text-[14.5px] text-error">{t("facts.pickFail")}</span>}
    </span>
  );
}
