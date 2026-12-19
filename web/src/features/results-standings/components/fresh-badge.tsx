import { Badge } from "@core/ui/badge";
import type { SourceRow } from "../data/rules";
import { updatedAgo } from "../domain/freshness";
import { day } from "./format";

// "Updated 2 hours ago" for one source, amber with the word Stale once it is older than the Admin setting.
export function FreshBadge({ source }: { source: SourceRow | undefined }) {
  if (!source) return null;
  const words = updatedAgo(source.age_minutes);
  return (
    <p className="flex flex-wrap items-center gap-2 text-[14.5px] text-muted">
      {source.stale ? <Badge tone="warn">Stale</Badge> : null}
      <span>{words}{source.latest_on ? ` · results through ${day(source.latest_on)}` : ""}</span>
    </p>
  );
}
