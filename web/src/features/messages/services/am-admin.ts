import "server-only";
import { call } from "./call";

// Whether the signed-in member is an admin (horsegpt.is_admin); only shows admin buttons, the database checks again.
export async function amAdmin(): Promise<boolean> {
  const r = await call<boolean>("is_admin", {});
  return r.ok && r.data === true;
}
