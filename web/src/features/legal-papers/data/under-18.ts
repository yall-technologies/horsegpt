import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";

/** True for a member under 18, who can't make papers. When it can't be read the forms show, and the database still refuses the save. */
export const isUnder18 = cache(async (): Promise<boolean> => {
  const { sb, userId } = await db();
  if (!userId) return false;
  const { data } = await sb.rpc("is_minor_account", { p_user: userId });
  return data === true;
});
