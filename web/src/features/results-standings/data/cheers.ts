import "server-only";
import { db } from "@core/data/db";

export type Cheers = { cheers: number; mine: boolean };
/** How many members cheered this run, and whether I did. Null when it didn't load. */
export async function cheersFor(key: string): Promise<Cheers | null> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("result_cheer_counts", { p_run_keys: [key] });
  if (error) { console.error("run cheers", error.message); return null; }
  const row = (data as { cheers: number; mine: boolean }[])[0];
  return { cheers: Number(row?.cheers ?? 0), mine: row?.mine ?? false };
}
