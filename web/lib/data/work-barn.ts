import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { teamPowers } from "@/lib/barn-team";
import { myBarns, type MyBarn } from "./barn-team";

/** The cookie the barn picker writes, so every barn screen opens on the barn picked last. */
export const PICKED_BARN = "barn";

/** Which barn a barn screen is about: the one asked for, the one picked last, one they own, then one they work at. */
export function chooseBarn(barns: readonly MyBarn[], ...wanted: (string | undefined)[]): MyBarn | null {
  for (const id of wanted) { const hit = barns.find((b) => b.barn_id === id); if (hit) return hit; }
  return barns.find((b) => b.my_role === "owner") ?? barns.find((b) => teamPowers(b).team) ?? barns[0] ?? null;
}

/** The barn the older barn screens read and save to. People who work at a barn get that one, not an empty screen. */
export const workBarn = cache(async (): Promise<{ id: string; name: string } | null> => {
  const [list, jar] = await Promise.all([myBarns(), cookies()]);
  const barn = chooseBarn(list.rows.filter((b) => teamPowers(b).team), jar.get(PICKED_BARN)?.value);
  return barn ? { id: barn.barn_id, name: barn.name } : null;
});
/** The barn a page is about when its address may name one. */
export async function workPick(barns: readonly MyBarn[], asked?: string): Promise<MyBarn | null> {
  return chooseBarn(barns, asked, (await cookies()).get(PICKED_BARN)?.value);
}
