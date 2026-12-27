import "server-only";
import { readRows } from "./call";

/** A member's display name, or null when there is no such member. */
export async function memberName(id: string): Promise<string | null> {
  const r = await readRows<string>("memberName", (sb) => sb.rpc("display_name", { p_user: id }));
  return r.rows[0]?.trim() || null;
}
