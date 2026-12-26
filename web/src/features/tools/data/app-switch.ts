import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";

const SWITCH = "app_tools";
/** The Admin on/off switch for this app. A missing row or a failed read leaves it on. */
export const toolsOn = cache(async (): Promise<boolean> => {
  const { sb, userId } = await db();
  if (!userId) return true;
  const { data, error } = await sb.rpc("flags");
  if (error) console.error("tools switch read", error.message);
  return ((data ?? []) as { key: string; enabled: boolean }[]).find((r) => r.key === SWITCH)?.enabled !== false;
});
