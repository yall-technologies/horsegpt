import "server-only";
import { rolePreset } from "@/lib/barn-team";
import { listOf } from "./options";

/** A job title from the Admin list, the role behind it, and what that role may see and do to start with. */
export async function titleOf(key: string) {
  const title = (await listOf("titles")).find((t) => t.key === key);
  if (!title) return null;
  const role = title.extra || "staff";
  return { label: title.label, role, may: rolePreset(role) };
}
