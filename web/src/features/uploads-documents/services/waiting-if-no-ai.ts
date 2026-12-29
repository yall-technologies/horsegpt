import "server-only";
import { aiReady } from "@core/ai";
import type { UploadRow } from "../domain/uploads-data-shared";

/** A file still in line says "waiting" while no AI is allowed or reachable, so nobody is told to come back in a minute. */
export async function waitingIfNoAi<T extends Pick<UploadRow, "status">>(rows: T[]): Promise<T[]> {
  if (!rows.some((r) => r.status === "reading")) return rows;
  const ready = await aiReady("vision", "papers").catch(() => true);
  return ready ? rows : rows.map((r) => (r.status === "reading" ? { ...r, status: "waiting" } : r));
}
