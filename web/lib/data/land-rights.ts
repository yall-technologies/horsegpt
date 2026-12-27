import "server-only";
import { me, myBarns, type MyBarn } from "./barn-team";

const CREW = new Set(["owner", "manager", "staff", "trainer"]);
/** The same rule the database uses for changing a farm's records. */
export const farmEditor = (b: MyBarn) => b.acts_for_owner || (b.can_edit && CREW.has(b.my_role));

type Mine = { owner_id: string; farm_id: string | null };
/** Whether the member may change a row of the land and ranch apps: it's theirs, or it's under a farm they can edit; `money` is the same for rent, prices and costs, and `runs` is for the owner and managers. The database decides again on every save. */
export async function landRights(): Promise<{ me: string | null; may: (row: Mine) => boolean; money: (row: Mine) => boolean; runs: (row: Mine) => boolean }> {
  const [userId, barns] = await Promise.all([me(), myBarns()]);
  const edit = new Set(barns.rows.filter(farmEditor).map((b) => b.barn_id));
  const money = new Set(barns.rows.filter((b) => b.acts_for_owner || (b.can_see_money && CREW.has(b.my_role))).map((b) => b.barn_id));
  const runs = new Set(barns.rows.filter((b) => b.acts_for_owner || b.my_role === "manager").map((b) => b.barn_id));
  const has = (set: Set<string>) => (r: Mine) => r.owner_id === userId || (r.farm_id !== null && set.has(r.farm_id));
  return { me: userId, may: has(edit), money: has(money), runs: has(runs) };
}
/** Keeps a list to the member's own rows and their farms' rows, where the database lets more through: an admin, or pets everyone may look at. */
export async function mineOnly(): Promise<string> {
  const [userId, barns] = await Promise.all([me(), myBarns()]);
  const farms = barns.rows.filter((b) => b.acts_for_owner || CREW.has(b.my_role)).map((b) => b.barn_id);
  return [`owner_id.eq.${userId}`, ...(farms.length ? [`farm_id.in.(${farms.join(",")})`] : [])].join(",");
}
