"use client";
import { useId } from "react";
import { useT } from "@core/i18n/client";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { lineLabel, needsLook, type PaperLine } from "../../domain/paper-lines";
import { FIELD } from "../../config/limits";

// One line from a paper: what it says, a box to correct it, and "Leave out".
export function PaperLineRow({ line, typed, skipped, onType, onSkip }: { line: PaperLine; typed: string | undefined; skipped: boolean; onType: (v: string) => void; onSkip: () => void }) {
  const t = useT();
  const id = useId();
  const quote = line.quote && line.quote.toLowerCase() !== line.value?.toLowerCase() ? line.quote : null;
  return (
    <li className="grid gap-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="font-semibold">{lineLabel(line.field, line.label)}</label>
        {needsLook(line) && !skipped && <Badge tone="warn">{t(line.value ? "lines.notSure" : "lines.unread")}</Badge>}
      </div>
      <div className="flex items-center gap-2">
        <input id={id} className={`input min-w-0 flex-1 ${skipped ? "line-through opacity-60" : ""}`} value={typed ?? line.value ?? ""} disabled={skipped}
          maxLength={FIELD.longText} autoComplete="off" onChange={(e) => onType(e.target.value)} aria-describedby={quote ? `${id}-q` : undefined} />
        <Button size="sm" variant="ghost" aria-pressed={skipped} onClick={onSkip}>{t(skipped ? "lines.putBack" : "lines.leaveOut")}</Button>
      </div>
      {quote && <p id={`${id}-q`} className="text-[14.5px] text-muted long-text">{t("lines.paperSays")} “{quote}”</p>}
    </li>
  );
}
