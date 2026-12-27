import "server-only";
import { readRows } from "./call";

/** A member's name as this reader may see it (an under 18 they don't know is "Young rider" and two letters), or null when there is no such member. */
export async function memberName(id: string): Promise<string | null> {
  const r = await readRows<string>("memberName", (sb) => sb.rpc("travel_name", { p_user: id }));
  return r.rows[0]?.trim() || null;
}
