import { Badge } from "@core/ui";
import type { Due } from "../domain/upkeep";
import { DUE_BADGE } from "../services/rig-words";

export function DueBadge({ state }: { state: Due }) {
  if (state === "none") return null;
  return <Badge tone={DUE_BADGE[state].tone}>{DUE_BADGE[state].words}</Badge>;
}
