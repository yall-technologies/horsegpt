import "server-only";
import { adminRpc } from "@/lib/directory-admin";
import type { PullRow } from "../domain/pull-words";

/** When each source last loaded, from the results database's own record. Null when it didn't answer. */
export async function readPulls(): Promise<{ rows: PullRow[] | null; readAt: number }> {
  const rows = await adminRpc<PullRow[]>("horsegpt_import_health", {}).catch(() => null);
  return { rows, readAt: Date.now() };
}
