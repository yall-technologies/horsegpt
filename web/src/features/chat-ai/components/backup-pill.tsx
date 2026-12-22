import { Badge } from "@core/ui";
import { BACKUP_PILL } from "../domain/lane5-limits";

export function BackupPill({ show }: { show: boolean }) {
  if (!show) return null;
  return <Badge>{BACKUP_PILL}</Badge>;
}
