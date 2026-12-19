import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import { isId } from "../domain/connect-data-shared";

export async function removeCamera(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("barn_cameras").delete().eq("id", id).select("id");
  if (error) return savedError(error, "removeCamera");
  if (!data?.length) return { ok: false, error: "Only the person who added it, or the barn's manager, can remove it." };
  return { ok: true, id };
}
