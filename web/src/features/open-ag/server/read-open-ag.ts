import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";

export async function listOpenAgTools() {
  const { sb } = await db();
  return loadRows<{ id: string; mcp_name: string; enabled: boolean }>(sb.from("open_ag_tools").select("id, mcp_name, enabled").order("mcp_name").limit(LIST.tools));
}
