import { Badge } from "@core/ui/badge";
import { statusWord } from "../domain/suggestion-board";

const TONE: Record<string, "neutral" | "ok" | "warn" | "teal"> = { planned: "teal", building: "warn", shipped: "ok" };

export function SuggestionStatusBadge({ status }: { status: string }) {
  return <Badge tone={TONE[status] ?? "neutral"}>{statusWord(status)}</Badge>;
}
