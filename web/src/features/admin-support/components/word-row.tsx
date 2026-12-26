import { Badge, Card } from "@core/ui";
import type { ListedWord } from "../server/fair-decisions";
import { wordSetAction } from "../services/word-set-action";
import { day } from "./bits";
import { ReasonForm } from "./reason-form";

export function WordRow({ word }: { word: ListedWord }) {
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 font-semibold long-text">{word.words}</span>
        <Badge tone={word.does === "stop" ? "danger" : "warn"}>{word.does === "stop" ? "Stops the post" : "Flags it for staff"}</Badge>
        <span className="text-[14px] text-muted tabular-nums">Added {day(word.created_at)}</span>
      </div>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Remove this one</summary>
        <ReasonForm action={wordSetAction} hidden={{ words: word.words }} idPrefix={`w-${word.id}`} reasonLabel="Why remove it (saved in the log)"
          buttons={[{ value: "remove", label: "Remove", variant: "danger" }]} />
      </details>
    </Card>
  );
}
