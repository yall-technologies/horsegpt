import "server-only";
import { db } from "@core/data/db";
import { myBarns } from "@/lib/data/barn-team";
import { readLiveFlag } from "@core/policy/live-flag";
import type { Animal, StockBarn } from "../domain/types";

const TEAM = new Set(["owner", "manager", "staff", "trainer"]);
/** The barns this member can see stock at, and what they may do there. */
export async function stockBarns(): Promise<StockBarn[]> {
  const [barns, team] = await Promise.all([myBarns(), readLiveFlag("stock_team")]);
  return barns.rows.filter((b) => b.my_role === "owner" || (team && (b.acts_for_owner || TEAM.has(b.my_role))))
    .map((b) => ({ id: b.barn_id, name: b.name, mine: b.my_role === "owner", edit: b.can_edit || b.acts_for_owner, money: b.can_see_money || b.acts_for_owner, health: b.can_see_health || b.acts_for_owner }));
}
export type Rights = { mine: boolean; edit: boolean; money: boolean; health: boolean };
/** What this member may do with something kept by an owner at a barn. The database checks again on every save. */
export async function rightsTo(a: Pick<Animal, "owner_id" | "barn_id">, barns: StockBarn[]): Promise<Rights> {
  const { userId } = await db();
  if (a.owner_id === userId) return { mine: true, edit: true, money: true, health: true };
  const b = barns.find((x) => x.id === a.barn_id);
  return { mine: false, edit: Boolean(b?.edit), money: Boolean(b?.money), health: Boolean(b?.health) };
}
