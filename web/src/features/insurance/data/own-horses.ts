import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { HorseChoice } from "@features/money";

/** Horses the member owns, alone or with a share. Only an owner asks about insuring one. */
export async function ownHorses(): Promise<HorseChoice[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  return (await loadRows<HorseChoice>(sb.rpc("cover_own_horses"))).rows;
}
